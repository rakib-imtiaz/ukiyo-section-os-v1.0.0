// The model pill in the composer (chat workspace v2, F6): "Balanced ▾" opens three rows, Fastest,
// Balanced (the default) and Best quality. The web app shows the plain labels and each row's cost
// limit for a plan; the desktop app shows the model word instead (the person's own AI engine, no
// credits). The choice goes up to the shell (onModel); the server checks it again.
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { ChatModel, ChatModelOption } from '../chatTypes';
import { modelName } from './chatText';
import { DEFAULT_MODEL, MODEL_LABELS, MODEL_ORDER, type AppKind, type Pricing } from './contract';
import { menuKeys, useDismiss, usePresence } from './MessageActions';

export const money = (usd: number) => `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The models in picker order, with their caps (only those the server offers). */
export const modelOptions = (models: ChatModelOption[]) => MODEL_ORDER.map((id) => models.find((option) => option.id === id)).filter((option): option is ChatModelOption => Boolean(option));

/** "Plan up to $0.75" (web) for one model; with pictures the cap rises per picture. */
export function planCap(option: ChatModelOption, pricing: Pricing, pictures = 0): string {
  return money(pricing.cost(option.planAiUsd + pictures * option.pictureAiUsd));
}

export function ModelPicker({ app, model, models, pricing, disabled, onModel }: {
  app: AppKind;
  model: ChatModel;
  /** view.models; empty (an older server): no picker, the server uses its default. */
  models: ChatModelOption[];
  pricing: Pricing;
  disabled: boolean;
  onModel: (model: ChatModel) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const state = usePresence(open);
  useDismiss(open, box, () => setOpen(false));
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);
  const options = modelOptions(models);
  if (!options.length) return null;
  const words = MODEL_LABELS[model] ?? MODEL_LABELS[DEFAULT_MODEL];
  const pill = modelName(model, app);
  return (
    <div className="bc-model" ref={box}>
      <button type="button" className="bc-model__pill" aria-haspopup="menu" aria-expanded={open} disabled={disabled}
        aria-label={`Model: ${app === 'web' ? words.label : modelName(model, app, 'long')}. Change the model`}
        data-tip={`Model: ${app === 'web' ? words.label : modelName(model, app, 'long')}`}
        onClick={() => setOpen((value) => !value)}>
        <span>{pill}</span><ChevronDown aria-hidden />
      </button>
      {state && (
        <div ref={menu} className="bc-pop bc-pop--up bc-pop--model" role="menu" aria-label="Model" data-state={state} onKeyDown={menuKeys}>
          <p className="bc-pop__head">Model</p>
          {options.map((option) => {
            const label = MODEL_LABELS[option.id];
            const on = option.id === model;
            return (
              <button key={option.id} type="button" role="menuitemradio" aria-checked={on} className={on ? 'is-on' : undefined}
                onClick={() => { setOpen(false); if (!on) onModel(option.id); }}>
                <span className="bc-pop__main">
                  <span className="bc-pop__label">
                    {label.label}{option.id === DEFAULT_MODEL && <em>Default</em>}
                    <span className="bc-pop__aside">{app === 'web' ? `Plan up to ${planCap(option, pricing)}` : label.word}</span>
                  </span>
                  <span className="bc-pop__note">{label.note}</span>
                </span>
                <span className="bc-pop__check" aria-hidden>{on && <Check />}</span>
              </button>
            );
          })}
          <p className="bc-pop__foot">{app === 'web' ? (pricing.owner ? 'Owner account: no credits are used.' : 'A plan costs what it uses, up to this amount.') : 'Runs on your own AI engine.'}</p>
        </div>
      )}
    </div>
  );
}
