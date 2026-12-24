import type { ComponentChildren } from 'preact'

/** The same few facts about each, on a wide screen. Every column has a share of the width, in percent. */
export const Table = ({ label, columns, opens, children }: { label: string; /** A row can be opened. */ opens?: boolean; columns: readonly (readonly [title: string, width: number])[]; children: ComponentChildren }) => (
  <table class={`t ${opens ? 'opens' : ''}`} aria-label={label}>
    <thead><tr>{columns.map(([title, width]) => <th key={title} scope="col" style={{ width: `${width}%` }}>{title}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table>
)
