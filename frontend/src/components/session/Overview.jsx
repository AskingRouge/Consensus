import { itemState, overviewOrder, readDimension } from '../../lib/room'
import { FinalBarline } from '../PageBar'
import MiniAxis from './MiniAxis'

/**
 * Every item against every dimension, largest disagreement first. Each
 * cell is a short axis with a dot per reviewer; a pencil underline spans
 * the disagreement when it's past the threshold. Choosing a row opens it
 * in the scoring view.
 */
export default function Overview({ items, scoresByItem, session, you, finished = false, onOpen }) {
  const ordered = overviewOrder(items, scoresByItem, session.rubric)
  const states = Object.fromEntries(items.map((i) => [i.id, itemState(i, scoresByItem[i.id] || [], you)]))
  const open = items.filter((i) => states[i.id].needsDiscussion).length
  const discussed = items.filter((i) => states[i.id].discussed).length
  const sealed = items.filter((i) => i.results_hidden).length

  return (
    <section className="overview" aria-labelledby="overview-title">
      <header className="overview__head">
        <h2 id="overview-title">Largest disagreement first</h2>
        <p>
          {/* Orange only when there's disagreement to discuss. */}
          {open > 0 ? <span className="is-pencil">{open} need discussion</span> : 'Nothing needs discussion'} ·{' '}
          {discussed} discussed
          {sealed > 0 && ` · ${sealed} sealed until you score`}
        </p>
        {finished && (
          // Said once, on the visit where you scored your last item.
          <p className="overview__done">
            <FinalBarline className="overview__fine" />
            {/* The counts beside the heading already say when nothing's open. */}
            You&rsquo;ve scored all {items.length}.{open > 0 && ` The room has ${open} to talk through.`}
          </p>
        )}
      </header>

      <div className="overview__scroll">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col" className="grid__num">
                <span className="visually-hidden">Item</span>
              </th>
              <th scope="col" className="grid__q">
                Question
              </th>
              {session.rubric.map((dim) => (
                <th scope="col" key={dim.name} className="grid__dim">
                  {dim.name}
                </th>
              ))}
              <th scope="col" className="grid__count">
                Scored
              </th>
              <th scope="col" className="grid__status">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((item) => {
              const scores = scoresByItem[item.id] || []
              const state = states[item.id]
              return (
                <tr
                  key={item.id}
                  className={state.needsDiscussion ? 'is-open' : undefined}
                  onClick={() => onOpen(item.id)}
                >
                  <td className="grid__num">
                    <span className="row__num">{item.order_index + 1}</span>
                  </td>
                  <th scope="row" className="grid__q">
                    <button type="button" className="grid__open" onClick={() => onOpen(item.id)}>
                      {item.question}
                    </button>
                  </th>
                  {session.rubric.map((dim) => (
                    <td key={dim.name} className="grid__dim">
                      {item.results_hidden ? (
                        <span className="grid__sealed">sealed</span>
                      ) : (
                        <MiniAxis
                          dim={dim}
                          reading={readDimension(dim, scores, item.disagreeing_dimensions || [])}
                          you={you}
                        />
                      )}
                    </td>
                  ))}
                  <td className="grid__count">
                    {scores.length}/{session.members.length}
                  </td>
                  <td className="grid__status">
                    <Status state={state} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Status({ state }) {
  if (state.sealed) return <span className="is-you">Score to see</span>
  if (state.needsDiscussion)
    return <span className="is-pencil">{state.reopened ? 'Reopened' : 'Needs discussion'}</span>
  if (state.discussed) return <span>Discussed</span>
  if (!state.mine) return <span className="is-you">Yours to score</span>
  // One score can't settle anything; it's agreement only once others weigh in.
  if (state.scoredCount < 2) return <span className="muted">Waiting on others</span>
  return <span className="muted">Settled</span>
}
