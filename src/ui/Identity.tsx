import { useId, useState } from 'react';
import { CopyButton } from './CopyButton';
import { formatRoute } from './router';
import { MODEL_RELATIONS } from './types';
import type { Bytes32 } from './types';

/** A validated Ethereum address to display verbatim, without shortening. */
export interface AddressProps {
  readonly value: `0x${string}`;
  readonly label?: string;
  readonly className?: string;
}

/** Full, wrapping address with a keyboard-accessible copy action. */
export function Address({ value, label = 'address', className = '' }: AddressProps) {
  return (
    <span className={`ui-kit ui-address ${className}`}>
      <code className="ui-identifier">{value}</code>
      <CopyButton value={value} label={label} />
    </span>
  );
}

/** A bytes32 value and its human-readable purpose (default "hash"). */
export interface HashTextProps {
  readonly value: Bytes32;
  readonly label?: string;
  readonly className?: string;
}

/** Short hash with full accessible text, a keyboard disclosure, and full-value copy. */
export function HashText({ value, label = 'hash', className = '' }: HashTextProps) {
  const [expanded, setExpanded] = useState(false);
  const fullId = useId();
  return (
    <span className={`ui-kit ui-hash ${className}`}>
      <span className="ui-hash-summary">
        <code className="ui-identifier" title={value}>
          <span aria-hidden="true">{value.length > 18 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value}</span>
          <span className="ui-sr-only">{label}: {value}</span>
        </code>
        <button type="button" className="ui-button" aria-expanded={expanded} aria-controls={fullId}
          onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide' : 'Show'} full {label}</button>
        <CopyButton value={value} label={label} />
      </span>
      <code id={fullId} className="ui-identifier ui-full-hash" hidden={!expanded}>{value}</code>
    </span>
  );
}

/** A registry slug must always be accompanied by its actual repository owner. */
export interface SlugWithOwnerProps {
  readonly slug: string;
  readonly owner: `0x${string}`;
  readonly repoId: Bytes32;
  /** Renders the slug as a heading of this level (the model card's title). */
  readonly headingLevel?: 1 | 2 | 3;
  readonly className?: string;
}

/**
 * Links to a repository and displays its owner and the permanent slug trust hint.
 * Three stacked lines: the slug (wraps anywhere), the full owner address in
 * monospace, and the hint on a line of its own. Only the slug is the heading, so
 * page-title typography never reaches the address or the hint.
 */
export function SlugWithOwner({ slug, owner, repoId, headingLevel, className = '' }: SlugWithOwnerProps) {
  const hintId = useId();
  const Line = headingLevel ? (`h${headingLevel}` as const) : 'div';
  return (
    <div className={`ui-kit ui-slug-with-owner ${className}`}>
      <Line className="ui-slug-line">
        <a className="ui-slug" href={formatRoute({ kind: 'model', repoId, tab: 'card' })} aria-describedby={hintId}>
          {slug || '(unnamed repository)'}
        </a>
      </Line>
      <div className="ui-owner"><span className="ui-muted">Owner</span><Address value={owner} label="repository owner" /></div>
      <p id={hintId} className="ui-slug-hint">slugs are first-come and prove nothing</p>
    </div>
  );
}

/** Accepts an enum name or numeric enum value; all other values display "unknown". */
export interface RelationBadgeProps {
  readonly relation: unknown;
  readonly className?: string;
}

/** Displays BASE, FINETUNE, QUANTIZED, ADAPTER, MERGE, or an explicit unknown badge. */
export function RelationBadge({ relation, className = '' }: RelationBadgeProps) {
  const name = MODEL_RELATIONS.find((value, index) => relation === value || relation === index || relation === BigInt(index)) ?? 'unknown';
  return <span className={`ui-kit ui-badge ${className}`} data-relation={name} aria-label={`Relation: ${name}`}>{name}</span>;
}

/** Optional styling hook for the fixed, non-configurable registry label. */
export interface RegistryLabelProps {
  readonly className?: string;
}

/** The registry ownership statement; it makes no claim about repository owners. */
export function RegistryLabel({ className = '' }: RegistryLabelProps = {}) {
  return <span className={`ui-kit ui-registry-label ${className}`}>registry: ownerless</span>;
}
