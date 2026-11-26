// Reusable design-system controls.

import React from "react";

export function Section(props: { title: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="section">
      <div className="section-title">{props.title}</div>
      {props.children}
    </div>
  );
}

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}): React.ReactElement {
  const { label, value, min, max, step, unit, onChange } = props;
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="field">
      <div className="field-label">
        <span>{label}</span>
        <span className="value">
          {Number.isInteger(step) ? value : value.toFixed(2)}
          {unit ?? ""}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--fill" as string]: `${pct}%` }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

export function ColorField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}): React.ReactElement {
  return (
    <div className="field">
      <div className="field-label">
        <span>{props.label}</span>
        <span className="value">{props.value}</span>
      </div>
      <input type="color" value={props.value} onChange={(e) => props.onChange(e.target.value)} />
    </div>
  );
}

export function SelectField(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}): React.ReactElement {
  return (
    <div className="field">
      <div className="field-label">
        <span>{props.label}</span>
      </div>
      <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CheckRow(props: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}): React.ReactElement {
  return (
    <label className="checkbox-row">
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span>{props.label}</span>
    </label>
  );
}

export function TextField(props: {
  label?: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
}): React.ReactElement {
  return (
    <div className="field">
      {props.label ? (
        <div className="field-label">
          <span>{props.label}</span>
        </div>
      ) : null}
      <input
        type="text"
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

export function Chips(props: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}): React.ReactElement {
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {props.options.map((o) => (
        <button
          key={o.value}
          className={`chip${props.value === o.value ? " active" : ""}`}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
