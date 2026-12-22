import { Component, type ReactNode } from 'react';

/** True from the moment a workspace panel fails until it is reloaded or left: its cleanup must not close the output it was driving. */
export const panelFailed = { now: false };

/**
 * An error while drawing a workspace takes only that workspace away: the top bar, Blackout and the output stay.
 * `overlay`: Camera, Map or Perform, which are drawn over Create and may have an output open.
 */
export class PanelBoundary extends Component<{ overlay?: boolean; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  // Runs before the failed panel's effects are cleaned up, and only for a failure that reached the screen.
  componentDidCatch() { if (this.props.overlay) panelFailed.now = true; }
  componentWillUnmount() { if (this.props.overlay) panelFailed.now = false; }
  private readonly reload = () => { if (this.props.overlay) panelFailed.now = false; this.setState({ failed: false }); };
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className={`panel-failed ${this.props.overlay ? 'live-shell' : ''}`} role="alert"><p>This panel stopped working.</p><button type="button" className="primary-button" onClick={this.reload}>Reload panel</button></section>;
  }
}
