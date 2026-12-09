import { cloneElement, useEffect, useId, useRef, type ReactElement, type ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { asset } from './api'

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="Degoo home">
      degoo<span>.</span>
    </Link>
  )
}
export function BackLink({ to = '/', children = 'Back to Degoo' }: { to?: string; children?: ReactNode }) {
  return (
    <Link className="back-link" to={to}>
      <ArrowLeft size={16} aria-hidden="true" /> {children}
    </Link>
  )
}
export function ErrorNote({ message }: { message: string }) {
  return message ? (
    <p className="error" role="alert">
      {message}
    </p>
  ) : null
}
export function Loading() {
  return (
    <p className="loading" role="status">
      Loading…
    </p>
  )
}
export function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </div>
  )
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const node = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    node.current?.showModal()
  }, [])
  return (
    <dialog
      ref={node}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === node.current) close()
      }}
      aria-label={title}
    >
      <div className="modal-inner">
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close dialog" onClick={close}>
            <X size={21} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Picture({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return src ? <img className={className} src={asset(src)} alt={alt} /> : null
}
export function CopyButton({ value, label = 'Copy link' }: { value: string; label?: string }) {
  const text = useRef<HTMLInputElement>(null)
  return (
    <div className="copy">
      <input ref={text} aria-label="Shareable URL" readOnly value={value} />
      <button
        type="button"
        className="button secondary"
        onClick={async (event) => {
          const button = event.currentTarget
          try {
            await navigator.clipboard.writeText(value)
            button.textContent = 'Copied'
          } catch {
            text.current?.select()
            button.textContent = 'Link selected'
          }
        }}
      >
        {label}
      </button>
    </div>
  )
}
