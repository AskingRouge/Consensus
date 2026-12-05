import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import * as api from '../api'
import { useSettled } from '../hooks/useArrival'
import useMediaQuery from '../hooks/useMediaQuery'
import { useSlowLoad } from '../hooks/useSlowLoad'
import { useWebSocket } from '../hooks/useWebSocket'
import { digitInput, itemState, matchesFilter, nextUnscored, uniqueViewers } from '../lib/room'
import { invalidateSession } from '../lib/stats'
import PageBar, { Progress } from './PageBar'
import { CHANGED_EVENT } from './Sidebar'
import PresenceIndicator from './PresenceIndicator'
import ItemList from './session/ItemList'
import MembersPanel from './session/MembersPanel'
import Overview from './session/Overview'
import Popover from './session/Popover'
import Reading, { Discussion } from './session/Reading'
import Room from './session/Room'

const STATUS_LABEL = {
  connecting: 'Connecting…',
  open: 'Live',
  closed: 'Reconnecting…',
}

const MOD = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform) ? '⌘' : 'Ctrl'

const SHORTCUTS = [
  [
    'Move',
    [
      ['J / K', 'Next / previous item'],
      ['↑ / ↓', 'Move through the item list'],
      ['Home / End', 'First / last item in the list'],
    ],
  ],
  [
    'Score',
    [
      ['1–9', 'Score the highlighted dimension'],
      ['P / F', 'Pass / fail'],
      ['Enter', 'Submit and go to the next item you haven’t scored'],
      ['Enter, Enter', 'In a blind session: submit and show the room, then move on'],
      ['Shift Enter', 'Submit and stay'],
    ],
  ],
  [
    'Discuss',
    [
      ['C', 'Write in the discussion'],
      [`${MOD} Enter`, 'Post a comment'],
      ['Esc', 'Leave the comment box'],
    ],
  ],
  ['Help', [['?', 'Show or hide these shortcuts']]],
]

// The first item of a batch, as the empty session shows it.
const SAMPLE_BATCH = `[
  {
    "question": "What is the withdrawal deadline?",
    "retrieved_context": "syllabus.pdf p.2: The last day to withdraw is March 3.",
    "generated_answer": "The withdrawal deadline is March 3rd."
  }
]`

const FLASH_GAP_MS = 2000

export default function SessionView({ you }) {
  const { sessionId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const [session, setSession] = useState(null)
  const [items, setItems] = useState(null)
  const [scoresByItem, setScoresByItem] = useState({}) // item id -> Score[]
  const [commentsByItem, setCommentsByItem] = useState({}) // item id -> Comment[]
  const [error, setError] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [selectedItemId, setSelectedItemId] = useState(() => searchParams.get('item'))
  const [view, setView] = useState(() => (searchParams.get('view') === 'overview' ? 'overview' : 'scoring'))
  const [filter, setFilter] = useState('all')
  // Your unsaved marks on one item. Tagged with the item so moving to
  // another item drops them without an effect: the draft for any other
  // item is just your saved score.
  const [draft, setDraft] = useState({ itemId: null, values: {} })
  const [active, setActive] = useState({ itemId: null, index: 0 })
  const [submitting, setSubmitting] = useState(false)
  // The blind item your last submit unsealed. You stay on it to see the
  // room; the next Enter moves on.
  const [revealedItemId, setRevealedItemId] = useState(null)
  const [scoreError, setScoreError] = useState(null)
  const [uploading, setUploading] = useState(false)
  // A file is being dragged over the page; dropping it adds its items.
  const [dragging, setDragging] = useState(false)
  // You scored your last item during this visit: the overview says so once.
  const [justFinished, setJustFinished] = useState(false)
  const [uploadError, setUploadError] = useState(null)
  const [blindError, setBlindError] = useState(null)
  const [flashes, setFlashes] = useState({}) // item id -> counter, replays the row highlight
  const lastFlash = useRef({}) // item id -> when its row last flashed
  const fileInputRef = useRef(null)
  const listRef = useRef(null)
  // Up to 1180px the room stacks under the item, and the discussion
  // follows the room rather than the answer, so the marks come first.
  const stacked = useMediaQuery('(max-width: 1180px)')
  const readingRef = useRef(null)
  const commentRef = useRef(null)
  const helpRef = useRef(null)
  const pendingDigit = useRef(null)
  // Set the moment a submit starts, before React re-renders with
  // `submitting`, so two quick presses can't send the score twice.
  const inFlight = useRef(false)
  const keyHandler = useRef(null)
  const dropHandler = useRef(null)
  const announceTimer = useRef(null)

  // A score update — whether it arrives live over the socket or comes
  // straight back from our own submit call — always means "replace this
  // reviewer's score on this item, and refresh the item's flag". Sharing
  // one function for both keeps a reviewer's own view correct even if
  // their WebSocket happens to be disconnected right when they submit.
  function applyScoreUpdate(payload) {
    // discussion rides along because a new disagreement can reopen a
    // discussed item as part of the same score submission. In a blind
    // session, an update about an item you haven't scored comes with
    // hidden: true and only says who scored, so the item is left as is.
    const { score, flagged, disagreeing_dimensions, discussion, hidden } = payload
    setScoresByItem((prev) => {
      const existing = prev[score.item_id] || []
      const idx = existing.findIndex((s) => s.reviewer_email === score.reviewer_email)
      const next = idx === -1 ? [...existing, score] : existing.map((s, i) => (i === idx ? score : s))
      return { ...prev, [score.item_id]: next }
    })
    if (hidden) return
    setItems((prev) =>
      prev
        ? prev.map((i) =>
            i.id === score.item_id ? { ...i, flagged, disagreeing_dimensions, discussion, results_hidden: false } : i,
          )
        : prev,
    )
  }

  // An item_update is a full snapshot of one item (sent when a member marks
  // it discussed or reopens it), so it simply replaces the stored copy.
  function applyItemUpdate(item) {
    setItems((prev) => (prev ? prev.map((i) => (i.id === item.id ? item : i)) : prev))
  }

  // A comment can arrive twice for the poster — once as the direct REST
  // response, once as the live broadcast echoed back to them — so this
  // is a dedupe-by-id append, not a plain append.
  function applyComment(comment) {
    setCommentsByItem((prev) => {
      const existing = prev[comment.item_id] || []
      if (existing.some((c) => c.id === comment.id)) return prev
      return { ...prev, [comment.item_id]: [...existing, comment] }
    })
  }

  // The rail's queue and open-disagreement counts come from the same
  // data; tell it to refresh after anything that changes them.
  function announceChange() {
    invalidateSession(sessionId)
    window.dispatchEvent(new Event(CHANGED_EVENT))
  }
  // Other reviewers' changes arrive in bursts; let the rail catch up once
  // things settle rather than refetching on every message.
  function announceSoon() {
    clearTimeout(announceTimer.current)
    announceTimer.current = setTimeout(announceChange, 1500)
  }

  // A row flashes when someone else's score, comment or Discussed mark
  // lands on it, at most once every couple of seconds per row, so a burst
  // of live updates reads as one event rather than a strobe.
  function flash(itemId) {
    const now = Date.now()
    if (now - (lastFlash.current[itemId] || 0) < FLASH_GAP_MS) return
    lastFlash.current[itemId] = now
    setFlashes((f) => ({ ...f, [itemId]: (f[itemId] || 0) + 1 }))
  }

  const { presence, status } = useWebSocket(sessionId, view === 'scoring' ? selectedItemId : null, {
    onScoreUpdate: (payload) => {
      applyScoreUpdate(payload)
      if (payload.score.reviewer_email !== you) {
        flash(payload.score.item_id)
        announceSoon()
      }
    },
    onComment: (comment) => {
      applyComment(comment)
      if (comment.author_email !== you) flash(comment.item_id)
    },
    onItemUpdate: (item) => {
      applyItemUpdate(item)
      const d = item.discussion
      const actor = d?.status === 'reopened' ? d.reopened_by : d?.discussed_by
      if (actor !== you) {
        flash(item.id)
        announceSoon()
      }
    },
    // The session changed as a whole (blind scoring on or off, a member
    // invited, items added), which can change what you're allowed to
    // see, so reload everything.
    onSessionUpdate: () => {
      load({ quiet: true })
      announceSoon()
    },
    // Changes sent while the connection was down never arrived; reload so
    // "Live" is true again.
    onReconnect: () => {
      load({ quiet: true })
      announceSoon()
    },
  })
  // Who's here when you open the session is simply there; only someone
  // arriving after the first presence snapshot fades in. The snapshot can
  // land before the session's data, so this waits for the page to be drawn.
  const presenceSettled = useSettled(presence.length > 0 && session && items ? sessionId : null)
  const pageLoad = useSlowLoad(!error && (!session || !items))

  useEffect(() => {
    load()
    return () => clearTimeout(announceTimer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  // Keep the address in step with what's open, so a reload or a shared
  // link lands on the same item and tab.
  useEffect(() => {
    const next = new URLSearchParams()
    if (selectedItemId) next.set('item', selectedItemId)
    if (view === 'overview') next.set('view', 'overview')
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedItemId, view])

  // Bring the open item's row into view and start its text at the top.
  useEffect(() => {
    if (!selectedItemId) return
    listRef.current?.querySelector(`[data-item="${selectedItemId}"]`)?.scrollIntoView({ block: 'nearest' })
    const main = readingRef.current
    main?.scrollTo?.({ top: 0 })
    main?.querySelector('.reading')?.scrollTo?.({ top: 0 })
  }, [selectedItemId, view])

  // The tab carries your progress, so it reads at a glance from another tab.
  useEffect(() => {
    if (!session || !items) return
    const left = items.filter((i) => !(scoresByItem[i.id] || []).some((s) => s.reviewer_email === you)).length
    const where = items.length === 0 ? 'no items' : left === 0 ? 'all scored' : `${left} left`
    document.title = `${session.name} · ${where} · Consensus`
  }, [session, items, scoresByItem, you])
  useEffect(() => () => void (document.title = 'Consensus'), [])

  // Drop a JSON or CSV file anywhere on the session to add its items.
  // Only drags that carry files count, so dragging text into the comment
  // box works as usual.
  useEffect(() => {
    let depth = 0
    const carriesFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files')
    const enter = (e) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      depth += 1
      setDragging(true)
    }
    const over = (e) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = dropHandler.current ? 'copy' : 'none'
    }
    const leave = (e) => {
      if (!carriesFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const drop = (e) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      const file = e.dataTransfer.files?.[0]
      if (file) dropHandler.current?.(file)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  // quiet: a background refresh, which keeps what's on screen if it fails
  // rather than replacing the page with the error.
  async function load({ quiet = false } = {}) {
    try {
      const [sessionData, itemsData, scoresData, commentsData] = await Promise.all([
        api.getSession(sessionId),
        api.listItems(sessionId),
        api.listScores(sessionId),
        api.listComments(sessionId),
      ])
      const grouped = groupByItem(scoresData)
      setSession(sessionData)
      setItems(itemsData)
      setScoresByItem(grouped)
      setCommentsByItem(groupByItem(commentsData))
      // Open the item from the link if there is one, otherwise the first
      // one you haven't scored.
      setSelectedItemId((cur) => {
        if (cur && itemsData.some((i) => i.id === cur)) return cur
        const first = itemsData.find((i) => !(grouped[i.id] || []).some((s) => s.reviewer_email === you))
        return (first || itemsData[0])?.id ?? null
      })
    } catch (err) {
      if (!quiet) setError(err)
    }
  }

  // In a blind session, scoring an item unlocks everyone else's scores and
  // the comments on it, which you weren't sent before, so fetch them now.
  async function loadRevealed() {
    const [scoresData, commentsData] = await Promise.all([api.listScores(sessionId), api.listComments(sessionId)])
    setScoresByItem(groupByItem(scoresData))
    setCommentsByItem(groupByItem(commentsData))
  }

  function handleUpload(e) {
    const file = e.target.files?.[0]
    if (file) addFile(file)
  }

  // addFile adds a batch from the file picker or a file dropped on the page.
  async function addFile(file) {
    if (uploading) return
    if (!/\.(json|csv)$/i.test(file.name)) {
      setUploadError(`${file.name} isn’t a JSON or CSV file.`)
      return
    }
    setUploading(true)
    setUploadError(null)
    try {
      const before = items?.length || 0
      await api.uploadItems(sessionId, file)
      const fresh = await api.listItems(sessionId)
      setItems(fresh)
      announceChange()
      setSelectedItemId((cur) => cur ?? fresh[0]?.id ?? null)
      const added = fresh.length - before
      setAnnouncement(`Added ${added} ${added === 1 ? 'item' : 'items'} from ${file.name}.`)
    } catch (err) {
      setUploadError(err.message)
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleToggleBlind(blind) {
    setBlindError(null)
    try {
      await api.setBlind(sessionId, blind)
      await load()
    } catch (err) {
      setBlindError(err.message)
    }
  }

  async function handleInvite(email) {
    await api.inviteMember(sessionId, email)
    setSession(await api.getSession(sessionId))
  }

  async function handlePostComment(itemId, text) {
    applyComment(await api.createComment(sessionId, itemId, text))
  }

  async function handleSetDiscussion(itemId, discussed) {
    applyItemUpdate(await api.setDiscussion(sessionId, itemId, discussed))
    announceChange()
  }

  if (error) {
    return (
      <>
        <PageBar title="Session" crumb={{ to: '/', label: 'Dashboard' }} />
        <div className="work-error">
          {error.status === 404 ? (
            <>
              <h2>This session isn&rsquo;t available</h2>
              <p>
                The link may be wrong, or you aren&rsquo;t a member of this session yet. Ask whoever created it to add
                your email from its Members panel.
              </p>
            </>
          ) : (
            <>
              <h2>Couldn&rsquo;t open this session</h2>
              <p>Check your connection and reload the page. If it keeps happening, the server may be down.</p>
            </>
          )}
          <Link className="btn" to="/">
            Back to the dashboard
          </Link>
        </div>
      </>
    )
  }

  if (!session || !items) {
    // The placeholders hold the page's shape from the start but only show
    // if the load is slow (see useSlowLoad).
    const quiet = pageLoad.placeholder ? '' : ' is-quiet'
    return (
      <>
        <header className={`page-bar${quiet}`} aria-busy="true">
          <div className="skeleton" style={{ height: 18, width: 260 }} />
        </header>
        <div className={`work work--loading${quiet}`} aria-hidden="true">
          <div className="work__list">
            {[0, 1, 2, 3, 4].map((n) => (
              <div key={n} className="skeleton skeleton-row" />
            ))}
          </div>
          <div className="work__main">
            <div className="reading">
              <div className="skeleton" style={{ height: 32, width: '70%', marginBottom: 24 }} />
              <div className="skeleton" style={{ height: 120 }} />
            </div>
            <div className="room" />
          </div>
        </div>
      </>
    )
  }

  const scoresFor = (id) => scoresByItem[id] || []
  const isScored = (id) => scoresFor(id).some((s) => s.reviewer_email === you)
  const states = Object.fromEntries(items.map((i) => [i.id, itemState(i, scoresFor(i.id), you)]))
  const selectedItem = items.find((i) => i.id === selectedItemId) || null
  const shown = items.filter((i) => matchesFilter(filter, states[i.id]))
  const leftToScore = items.filter((i) => !isScored(i.id)).length
  const anyScores = Object.values(scoresByItem).some((list) => list.length > 0)
  // The server locks blind scoring once the first score is in.
  const canToggleBlind = session.created_by === you && !session.scoring_started_at && !anyScores
  const exportBlocked = session.blind && leftToScore > 0

  const mine = selectedItem ? scoresFor(selectedItem.id).find((s) => s.reviewer_email === you) : null
  const draftValues =
    selectedItem && draft.itemId === selectedItem.id ? draft.values : { ...(mine?.rubric_scores || {}) }
  const activeIndex =
    selectedItem && active.itemId === selectedItem.id
      ? active.index
      : Math.max(
          0,
          session.rubric.findIndex((d) => draftValues[d.name] === undefined),
        )
  const complete = session.rubric.every((d) => draftValues[d.name] !== undefined)
  // Your saved score, untouched: Enter moves on instead of saving it again.
  const unchanged = Boolean(mine) && session.rubric.every((d) => draftValues[d.name] === mine.rubric_scores?.[d.name])
  const nextItem = selectedItem ? nextUnscored(items, selectedItem.id, isScored) : null
  // Submitting this item unseals other reviewers' marks, so Enter stays to
  // show them instead of moving on.
  const willReveal = Boolean(selectedItem?.results_hidden) && scoresFor(selectedItem.id).some((s) => s.hidden)
  const justRevealed = unchanged && revealedItemId === selectedItem?.id
  const needDiscussion = items.filter(
    (i) => i.flagged && !i.results_hidden && i.discussion?.status !== 'discussed',
  ).length

  function select(id) {
    if (id === selectedItemId) return
    pendingDigit.current = null
    setScoreError(null)
    setSelectedItemId(id)
  }

  function step(delta) {
    const list = shown.length ? shown : items
    if (!list.length) return
    const at = list.findIndex((i) => i.id === selectedItemId)
    const next = at === -1 ? list[0] : list[Math.min(list.length - 1, Math.max(0, at + delta))]
    select(next.id)
  }

  function setValue(index, value, { stay = false } = {}) {
    if (!selectedItem) return
    const dim = session.rubric[index]
    const values = { ...draftValues }
    if (value === undefined) delete values[dim.name]
    else values[dim.name] = value
    setDraft({ itemId: selectedItem.id, values })
    setScoreError(null)
    const nextIndex = stay ? index : Math.min(session.rubric.length - 1, index + 1)
    setActive({ itemId: selectedItem.id, index: nextIndex })
  }

  async function submit({ advance }) {
    if (!selectedItem || !complete || submitting || inFlight.current) return
    if (unchanged) {
      if (!advance) return
      if (nextItem) {
        select(nextItem.id)
        setAnnouncement(`Item ${nextItem.order_index + 1} of ${items.length}: ${nextItem.question}`)
      } else {
        setView('overview')
        setAnnouncement(`All ${items.length} scored. Showing the overview.`)
      }
      return
    }
    const itemId = selectedItem.id
    inFlight.current = true
    setSubmitting(true)
    setScoreError(null)
    try {
      const result = await api.submitScore(sessionId, itemId, draftValues)
      applyScoreUpdate(result)
      announceChange()
      setDraft({ itemId: null, values: {} })
      setActive({ itemId: null, index: 0 })
      if (session.blind) loadRevealed().catch((err) => setScoreError(err.message))
      // A first submit that unseals the room stays put so you can read it;
      // nothing waits on the reveal, and the next Enter moves on.
      const stay = willReveal
      setRevealedItemId(stay ? itemId : null)
      // This was the last item you hadn't scored.
      const finished = !isScored(itemId) && leftToScore === 1
      if (finished) setJustFinished(true)
      const next = advance && !stay ? nextUnscored(items, itemId, isScored) : null
      if (next) select(next.id)
      setAnnouncement(
        `Saved your score for item ${selectedItem.order_index + 1}.` +
          (stay ? ' The other reviewers’ scores are showing. Press Enter for the next item.' : '') +
          (finished ? ` You’ve scored all ${items.length} items.` : '') +
          (next ? ` Item ${next.order_index + 1} of ${items.length}: ${next.question}` : ''),
      )
    } catch (err) {
      setScoreError(err.message)
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  function onKey(e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.target
    const typing = t.closest?.('input, textarea, select, [contenteditable="true"]')
    if (typing) return
    if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
      e.preventDefault()
      const dlg = helpRef.current
      if (dlg?.open) dlg.close()
      else dlg?.showModal()
      return
    }
    if (view !== 'scoring' || !selectedItem) return
    const onControl = t.closest?.('button, a, summary')

    if (e.key === 'j' || e.key === 'J') {
      e.preventDefault()
      step(1)
    } else if (e.key === 'k' || e.key === 'K') {
      e.preventDefault()
      step(-1)
    } else if (/^[0-9]$/.test(e.key)) {
      scoreDigit(Number(e.key))
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'f' || e.key === 'F') {
      const order = session.rubric.map((_, i) => (activeIndex + i) % session.rubric.length)
      const target = order.find((i) => session.rubric[i].type === 'pass_fail')
      if (target !== undefined) setValue(target, e.key.toLowerCase() === 'p' ? 1 : 0)
    } else if (e.key === 'Enter' && !onControl) {
      e.preventDefault()
      // A held Enter repeats; only a fresh press submits or moves on, so
      // holding it after a submit can't skip past the reveal.
      if (e.repeat) return
      submit({ advance: !e.shiftKey })
    } else if (e.key === 'c' || e.key === 'C') {
      if (commentRef.current) {
        e.preventDefault()
        commentRef.current.focus()
      }
    }
  }

  // Number keys score the highlighted row. On scales past 9 a second
  // digit can follow quickly ("1", "0" is 10); the row moves on once the
  // value can't grow any further or the moment passes.
  function scoreDigit(digit) {
    const dim = session.rubric[activeIndex]
    if (!dim || dim.type === 'pass_fail') return
    const now = Date.now()
    const prev = pendingDigit.current?.index === activeIndex ? pendingDigit.current : null
    const { value, pending } = digitInput(prev, digit, dim.scale_max, now)
    clearTimeout(pendingDigit.current?.timer)
    pendingDigit.current = null
    if (value === null) return
    if (pending) {
      setValue(activeIndex, value, { stay: true })
      const index = activeIndex
      const itemId = selectedItem.id
      pendingDigit.current = {
        ...pending,
        index,
        timer: setTimeout(() => {
          pendingDigit.current = null
          setActive((a) =>
            a.itemId === itemId && a.index === index
              ? { itemId, index: Math.min(session.rubric.length - 1, index + 1) }
              : a,
          )
        }, 600),
      }
    } else {
      setValue(activeIndex, value)
    }
  }

  keyHandler.current = onKey
  dropHandler.current = addFile

  return (
    <>
      <SessionKeys handler={keyHandler} />
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
      <PageBar
        title={session.name}
        crumb={{ to: '/', label: 'Dashboard' }}
        status={
          <>
            <span className={`pill${status === 'open' ? ' pill--live' : ''}`} role="status">
              {STATUS_LABEL[status]}
            </span>
            {session.blind && (
              <span
                className="pill pill--blind"
                title="Other reviewers' marks, the disagreement flag and the discussion on an item stay hidden until you've scored it"
              >
                Blind until you score
              </span>
            )}
          </>
        }
      >
        {items.length > 0 && (
          <div className="seg" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'scoring'} onClick={() => setView('scoring')}>
              Scoring
            </button>
            <button type="button" aria-pressed={view === 'overview'} onClick={() => setView('overview')}>
              Overview
            </button>
          </div>
        )}
        {items.length > 0 && <Progress done={items.length - leftToScore} total={items.length} />}
        <PresenceIndicator presence={presence} itemId={undefined} you={you} settled={presenceSettled} />
        <Popover label={`Members · ${session.members.length}`}>
          <MembersPanel
            session={session}
            you={you}
            presence={presence}
            onInvite={handleInvite}
            canToggleBlind={canToggleBlind}
            onToggleBlind={handleToggleBlind}
            blindError={blindError}
          />
        </Popover>
        {exportBlocked ? (
          <button
            type="button"
            className="btn"
            disabled
            title="The export holds every reviewer's scores, so in a blind session it opens once you've scored every item"
          >
            Export · {leftToScore} left
          </button>
        ) : (
          <Popover label="Export">
            {(close) => (
              <div className="menu">
                <a
                  className="menu__item"
                  href={`${api.API_BASE}/api/sessions/${sessionId}/export?format=csv`}
                  onClick={close}
                >
                  CSV<span>one row per score</span>
                </a>
                <a
                  className="menu__item"
                  href={`${api.API_BASE}/api/sessions/${sessionId}/export?format=json`}
                  onClick={close}
                >
                  JSON<span>items with scores and comments</span>
                </a>
              </div>
            )}
          </Popover>
        )}
      </PageBar>

      <input
        ref={fileInputRef}
        id="upload-items"
        className="visually-hidden"
        type="file"
        accept=".json,.csv"
        aria-label="Add items from a JSON or CSV file"
        onChange={handleUpload}
        disabled={uploading}
        tabIndex={-1}
      />
      {dragging && (
        <div className="drop-target" aria-hidden="true">
          <p>
            <strong>Drop to add items</strong>
            <span>JSON or CSV, added to {session.name}</span>
          </p>
        </div>
      )}

      {items.length === 0 ? (
        <div className="work-empty">
          <h2>No items yet</h2>
          <p>Add a batch to start scoring: a JSON or CSV file from your evaluation run.</p>
          <div className="work-empty__actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? 'Adding…' : 'Add items'}
            </button>
            <span>or drop the file anywhere on this page</span>
          </div>
          {uploadError && <p className="error-text small">{uploadError}</p>}
          <SampleBatch />
          <p className="work-empty__csv">
            A CSV works the same way, with the header row <code>question,retrieved_context,generated_answer</code>.
          </p>
        </div>
      ) : view === 'overview' ? (
        <Overview
          items={items}
          scoresByItem={scoresByItem}
          session={session}
          you={you}
          finished={justFinished && leftToScore === 0}
          onOpen={(id) => {
            select(id)
            setView('scoring')
          }}
        />
      ) : (
        <div className={`work${pageLoad.reveal ? ' is-revealing' : ''}`}>
          <div className="work__list">
            <ItemList
              ref={listRef}
              items={items}
              states={states}
              scoresByItem={scoresByItem}
              session={session}
              presence={presence}
              presenceSettled={presenceSettled}
              you={you}
              filter={filter}
              onFilter={setFilter}
              selectedId={selectedItemId}
              onSelect={select}
              flashes={flashes}
            />
            <div className="work__list-foot">
              <button
                type="button"
                className="btn btn--text"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? 'Adding…' : '+ Add items'}
              </button>
              <span>JSON or CSV</span>
              {uploadError && <p className="error-text small">{uploadError}</p>}
            </div>
          </div>

          {selectedItem && (
            <div className="work__main" ref={readingRef}>
              <Reading
                ref={commentRef}
                item={selectedItem}
                rubric={session.rubric}
                scores={scoresFor(selectedItem.id)}
                position={items.indexOf(selectedItem) + 1}
                total={items.length}
                viewers={uniqueViewers(presence, selectedItem.id, you)}
                comments={commentsByItem[selectedItem.id] || []}
                you={you}
                onPrev={() => step(-1)}
                onNext={() => step(1)}
                onPostComment={handlePostComment}
                onShowKeys={() => helpRef.current?.showModal()}
                discussion={!stacked}
              />
              <Room
                item={selectedItem}
                session={session}
                scores={scoresFor(selectedItem.id)}
                you={you}
                draft={draftValues}
                activeDim={activeIndex}
                onActivate={(index) => setActive({ itemId: selectedItem.id, index })}
                onSet={setValue}
                onSubmit={submit}
                submitting={submitting}
                scoreError={scoreError}
                onSetDiscussion={handleSetDiscussion}
                after={{
                  unchanged,
                  willReveal,
                  justRevealed,
                  hasNext: Boolean(nextItem),
                  total: items.length,
                  needDiscussion,
                }}
              />
              {stacked && (
                <Discussion
                  ref={commentRef}
                  className="work__discussion"
                  item={selectedItem}
                  rubric={session.rubric}
                  scores={scoresFor(selectedItem.id)}
                  comments={commentsByItem[selectedItem.id] || []}
                  you={you}
                  onPostComment={handlePostComment}
                />
              )}
            </div>
          )}
        </div>
      )}

      <dialog ref={helpRef} className="keys-help" aria-labelledby="keys-help-title">
        <h2 id="keys-help-title">Keyboard</h2>
        {SHORTCUTS.map(([group, keys]) => (
          <section key={group} className="keys-help__group" aria-label={group}>
            <h3>{group}</h3>
            <dl>
              {keys.map(([k, what]) => (
                <div key={k}>
                  <dt>
                    <kbd>{k}</kbd>
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <form method="dialog">
          <button type="submit" className="btn">
            Close
          </button>
        </form>
      </dialog>
    </>
  )
}

// SampleBatch shows the shape of one item, with a button to copy it as a
// starting file.
function SampleBatch() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <figure className="sample">
      <figcaption>Each item is a question, the context the model retrieved, and the answer it gave:</figcaption>
      <pre>
        <code>{SAMPLE_BATCH}</code>
      </pre>
      <button
        type="button"
        className="btn btn--text sample__copy"
        onClick={() =>
          navigator.clipboard
            ?.writeText(SAMPLE_BATCH)
            .then(() => setCopied(true))
            // Clipboard blocked: the sample is still there to select.
            .catch(() => {})
        }
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </figure>
  )
}

// SessionKeys listens for the session view's shortcuts. The handler lives
// in a ref the view refreshes on every render, so the listener is added
// once and always sees current state.
function SessionKeys({ handler }) {
  useEffect(() => {
    const listen = (e) => handler.current?.(e)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [handler])
  return null
}

// groupByItem turns a flat list of scores or comments into {itemId: [...]}.
function groupByItem(list) {
  const out = {}
  for (const entry of list) {
    ;(out[entry.item_id] ||= []).push(entry)
  }
  return out
}
