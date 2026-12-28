// Light text on the page: titles, points, bold words and links. Never HTML.
import { blocks, type Bit } from '../model/more';

const Bits = ({ l }: { l: Bit[] }) => (
  <>
    {l.map((x, i) =>
      typeof x === 'string' ? (
        x
      ) : 'b' in x ? (
        <b key={i}>{x.b}</b>
      ) : (
        <a key={i} href={x.to} target="_blank" rel="noopener noreferrer">
          {x.a}
        </a>
      ),
    )}
  </>
);
export const Text = ({ t }: { t: string }) => (
  <div class="lt">
    {blocks(t).map((x, i) =>
      x.k === 'code' ? (
        <pre key={i} tabIndex={0}>
          <code>{x.t}</code>
        </pre>
      ) : x.k === 'h' ? (
        <h4 key={i}>
          <Bits l={x.l} />
        </h4>
      ) : x.k === 'q' ? (
        <blockquote key={i}>
          <Bits l={x.l} />
        </blockquote>
      ) : 'i' in x && x.k === 'ul' ? (
        <ul key={i}>
          {x.i.map((y, j) => (
            <li key={j}>
              <Bits l={y} />
            </li>
          ))}
        </ul>
      ) : 'i' in x ? (
        <ol key={i}>
          {x.i.map((y, j) => (
            <li key={j}>
              <Bits l={y} />
            </li>
          ))}
        </ol>
      ) : (
        <p key={i}>
          <Bits l={x.l} />
        </p>
      ),
    )}
  </div>
);
/** A panel that folds, as its title row says. */
export const Fold = ({
  n,
  side,
  open,
  children,
}: {
  n: string;
  side?: string;
  open?: boolean;
  children: preact.ComponentChildren;
}) => (
  <details class="leaf0" open={open}>
    <summary>
      <span>{n}</span>
      {side && <small>{side}</small>}
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M6 9.500L12 15.500l6-6" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </summary>
    <div>{children}</div>
  </details>
); // prettier-ignore
