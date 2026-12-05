import { useEffect, useRef, useState } from 'react'
import { API_BASE } from '../api'
import { orderPresence } from '../lib/room'

const WS_BASE = API_BASE.replace(/^http/, 'ws')

const INITIAL_RECONNECT_DELAY_MS = 1000
const MAX_RECONNECT_DELAY_MS = 15000

/**
 * Manages the live connection to one review session: presence, score
 * updates, and comments. Reconnects automatically with exponential
 * backoff, and — since the hub broadcasts full snapshots, not deltas — a
 * client that just reconnected renders correctly from the very next
 * presence message without needing any special "catch up" logic.
 *
 * `viewItemId` is the item the caller is currently looking at (or null).
 * Whenever it changes, or the socket (re)connects, the current value is
 * sent to the server so presence reflects it — this is also how a dropped
 * connection resyncs its state automatically on reconnect, per the
 * project's non-functional requirements.
 *
 * Score, comment and item messages are changes, not snapshots, so any sent
 * while the connection was down are lost; `onReconnect` fires each time
 * the socket comes back (not on the first connect) so the caller can
 * reload what it shows.
 *
 * `onScoreUpdate`/`onComment`/`onItemUpdate`/`onSessionUpdate` are called with each message's payload as
 * it arrives. They're callbacks rather than accumulated state because the
 * right way to merge a score update (upsert by reviewer) or a comment
 * (append, but only once) is something only the caller knows — the hook
 * itself has no business deciding that.
 */
export function useWebSocket(
  sessionId,
  viewItemId,
  { onScoreUpdate, onComment, onItemUpdate, onSessionUpdate, onReconnect } = {},
) {
  const [presence, setPresence] = useState([])
  const [status, setStatus] = useState('connecting') // 'connecting' | 'open' | 'closed'

  const socketRef = useRef(null)
  const viewItemIdRef = useRef(viewItemId)
  const reconnectDelayRef = useRef(INITIAL_RECONNECT_DELAY_MS)
  const reconnectTimerRef = useRef(null)
  const closedByCallerRef = useRef(false)
  // Whether this session's socket has been open before, so the next open
  // is a reconnect.
  const openedBeforeRef = useRef(false)

  const onScoreUpdateRef = useRef(onScoreUpdate)
  const onCommentRef = useRef(onComment)
  useEffect(() => {
    onScoreUpdateRef.current = onScoreUpdate
  }, [onScoreUpdate])
  useEffect(() => {
    onCommentRef.current = onComment
  }, [onComment])
  const onItemUpdateRef = useRef(onItemUpdate)
  const onSessionUpdateRef = useRef(onSessionUpdate)
  useEffect(() => {
    onItemUpdateRef.current = onItemUpdate
  }, [onItemUpdate])
  useEffect(() => {
    onSessionUpdateRef.current = onSessionUpdate
  }, [onSessionUpdate])
  const onReconnectRef = useRef(onReconnect)
  useEffect(() => {
    onReconnectRef.current = onReconnect
  }, [onReconnect])

  function sendViewItem(itemId) {
    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'view_item', item_id: itemId || '' }))
    }
  }

  useEffect(() => {
    viewItemIdRef.current = viewItemId
    sendViewItem(viewItemId)
  }, [viewItemId])

  useEffect(() => {
    if (!sessionId) return undefined

    closedByCallerRef.current = false
    openedBeforeRef.current = false

    function connect() {
      setStatus('connecting')
      const socket = new WebSocket(`${WS_BASE}/ws/sessions/${sessionId}`)
      socketRef.current = socket

      socket.onopen = () => {
        setStatus('open')
        reconnectDelayRef.current = INITIAL_RECONNECT_DELAY_MS
        // Resync: tell the server what we're viewing right now, in case
        // this is a reconnect after a dropped connection.
        sendViewItem(viewItemIdRef.current)
        if (openedBeforeRef.current) onReconnectRef.current?.()
        openedBeforeRef.current = true
      }

      socket.onmessage = (event) => {
        let msg
        try {
          msg = JSON.parse(event.data)
        } catch {
          return
        }
        switch (msg.type) {
          case 'presence':
            setPresence(orderPresence(msg.payload))
            break
          case 'score_update':
            onScoreUpdateRef.current?.(msg.payload)
            break
          case 'comment':
            onCommentRef.current?.(msg.payload)
            break
          case 'item_update':
            onItemUpdateRef.current?.(msg.payload)
            break
          case 'session_update':
            onSessionUpdateRef.current?.(msg.payload)
            break
          default:
            break
        }
      }

      socket.onclose = () => {
        // If a newer socket has already replaced this one in socketRef
        // (e.g. this effect's cleanup ran and a fresh connect() happened
        // — as React StrictMode's dev-mode double-invoke does, or a fast
        // unmount/remount of the same session), this close event is for a
        // stale generation. Reconnecting here would create a duplicate
        // live connection alongside the newer one, which is exactly what
        // caused two presence entries for one browser tab in testing.
        if (socketRef.current !== socket) return
        setStatus('closed')
        if (closedByCallerRef.current) return
        reconnectTimerRef.current = setTimeout(() => {
          reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 2, MAX_RECONNECT_DELAY_MS)
          connect()
        }, reconnectDelayRef.current)
      }

      socket.onerror = () => {
        socket.close()
      }
    }

    connect()

    return () => {
      closedByCallerRef.current = true
      clearTimeout(reconnectTimerRef.current)
      socketRef.current?.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  return { presence, status }
}
