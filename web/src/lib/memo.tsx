import { Component, type ComponentType } from 'preact'

/** Draws a component again only when what it is given changed. */
export function memo<P extends object>(C: ComponentType<P>): ComponentType<P> {
  return class extends Component<P> {
    override shouldComponentUpdate(next: P) {
      const now = this.props as Record<string, unknown>, then = next as Record<string, unknown>
      return Object.keys(then).length !== Object.keys(now).length || Object.keys(then).some(k => then[k] !== now[k])
    }
    override render() { return <C {...this.props} /> }
  }
}
