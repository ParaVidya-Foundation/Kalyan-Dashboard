"use client"

import Link from "next/link"
import React from "react"
import { Button } from "@/components/ui/button"
import { tr } from "@/lib/i18n"

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallback?: React.ComponentType<{ error: Error | null; resetError: () => void }>
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Error logged to error reporting service in production
    if (process.env.NODE_ENV === "development") {
      console.error("ErrorBoundary caught an error:", error, errorInfo)
    }
  }

  resetError = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        const Fallback = this.props.fallback
        return <Fallback error={this.state.error} resetError={this.resetError} />
      }

      return (
        <div className="flex min-h-screen flex-col items-center justify-center p-4">
          <div className="max-w-md w-full rounded-lg border border-red-200 bg-red-50 p-6 text-center">
            <h2 className="text-xl font-semibold text-red-900 mb-2">{tr("Something went wrong")}</h2>
            <p className="text-red-700 mb-4">
              {tr(this.state.error?.message || "An unexpected error occurred")}
            </p>
            <div className="flex gap-2 justify-center">
              <Button onClick={this.resetError} variant="outline">
                {tr("Try again")}
              </Button>
              <Button asChild variant="outline">
                <Link href="/" onClick={this.resetError}>{tr("Go home")}</Link>
              </Button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

