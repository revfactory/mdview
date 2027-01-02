import Link from 'next/link';
import { toolNotes, type NoteBlock, type NoteCell, type ToolNote, type ToolNoteSlug } from '@/lib/tool-notes';

function cellProps(cell: NoteCell): { text: string; colSpan?: number; rowSpan?: number } {
  return typeof cell === 'string' ? { text: cell } : { text: cell.text, colSpan: cell.cols, rowSpan: cell.rows };
}

function Block({ block }: { block: NoteBlock }) {
  if (block.kind === 'list') {
    const items = block.items.map((item) => <li key={item}>{item}</li>);
    return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
  }
  if (block.kind !== 'table') {
    return <p className={block.kind === 'text' ? undefined : `guide-example-${block.kind}`}>{block.text}</p>;
  }
  // A header cell that spans rows also covers the next row.
  const first = block.rows[0].map(cellProps);
  const headerRows = block.plain ? 0 : Math.max(1, ...first.map((cell) => cell.rowSpan ?? 1));
  const row = (cells: readonly NoteCell[], index: number) => (
    <tr key={index}>
      {cells.map((cell, column) => {
        const { text, ...span } = cellProps(cell);
        return index < headerRows
          ? <th key={column} scope={span.colSpan ? 'colgroup' : 'col'} {...span}>{text}</th>
          : <td key={column} {...span}>{text}</td>;
      })}
    </tr>
  );
  return (
    <div className="guide-example-table">
      <table>
        {headerRows > 0 && <thead>{block.rows.slice(0, headerRows).map(row)}</thead>}
        <tbody>{block.rows.slice(headerRows).map((cells, index) => row(cells, index + headerRows))}</tbody>
      </table>
    </div>
  );
}

/** Static content below a converter. It never reads or changes the visitor's input. */
export function ToolNotes({ tool, className = '' }: { tool: ToolNoteSlug; className?: string }) {
  const note: ToolNote = toolNotes[tool];
  const section = `guide-section guide-tool-notes ${className}`.trim();
  return (
    <>
      <section className={section}>
        <h2>{note.example.title}</h2>
        <p>{note.example.intro}</p>
        <div className="guide-comparison guide-example-panes">
          {note.example.panes.map((pane) => (
            <figure key={pane.label}>
              <figcaption>{pane.label}</figcaption>
              {pane.code !== undefined
                ? <pre tabIndex={0} aria-label={pane.label}><code>{pane.code}</code></pre>
                : <div className="guide-example-doc">{pane.blocks?.map((block, index) => <Block key={index} block={block} />)}</div>}
            </figure>
          ))}
        </div>
        <p>{note.example.notice}</p>
      </section>
      <section className={section}>
        <h2>{note.uses.title}</h2>
        {note.uses.items.map((item) => (
          <div key={item.title} className="guide-question">
            <h3>{item.title}</h3>
            <p>{item.text}</p>
          </div>
        ))}
      </section>
      <section className={section}>
        <h2>{note.checks.title}</h2>
        <ul className="guide-bullets">{note.checks.items.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>
      <section className={section}>
        <h2>자주 묻는 질문</h2>
        {note.faq.map((item) => (
          <div key={item.question} className="guide-question">
            <h3>{item.question}</h3>
            <p>{item.answer}{item.link && <>{' '}<Link href={item.link.href} prefetch={false} className="guide-editor-link">{item.link.label}</Link></>}</p>
          </div>
        ))}
      </section>
    </>
  );
}
