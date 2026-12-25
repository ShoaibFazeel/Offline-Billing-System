import { Component } from "react"

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error("App error boundary caught an error", error, errorInfo)
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null })
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="room flex min-h-screen items-center justify-center p-6">
          <div className="dialog max-w-lg p-8">
            <h2 className="text-xl font-semibold tracking-tight">Something went wrong</h2>
            <p className="mt-2 text-sm text-ink-soft">
              The app hit an unexpected error while rendering this section. You can retry the app or continue working after a refresh.
            </p>
            <div className="mt-6 flex gap-2">
              <button
                onClick={this.handleRetry}
                className="pill-dark"
              >
                Reload app
              </button>
              <button
                onClick={() => this.setState({ hasError: false, error: null })}
                className="pill-light"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
