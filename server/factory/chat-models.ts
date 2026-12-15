// Build chat models (chat workspace v2, plan F6 and section 6.4). The owner picks one of three models
// per request: Fastest ('haiku'), Balanced ('sonnet', the default) and Best quality ('opus'). Each has
// its own AI cost caps for a plan run and an apply run, and a little more per picture (F5). The caps
// are AI dollars; the web app holds cap × markup in credits (chat-billing.ts). The desktop app holds
// nothing: the cap only limits the run.
import type { BotModel } from './types';

export interface ChatModelCaps {
  /** The most a plan run may spend, in AI dollars. */
  planCapUsd: number;
  /** The most an apply run may spend, in AI dollars. */
  applyCapUsd: number;
  /** Added to both caps for each picture of the request. */
  pictureCapUsd: number;
}

export const CHAT_MODELS: Record<BotModel, ChatModelCaps> = {
  haiku: { planCapUsd: 0.05, applyCapUsd: 0.25, pictureCapUsd: 0.005 },
  sonnet: { planCapUsd: 0.25, applyCapUsd: 1.0, pictureCapUsd: 0.03 },
  opus: { planCapUsd: 0.5, applyCapUsd: 2.0, pictureCapUsd: 0.06 },
};

/** The order the composer shows them in. */
export const CHAT_MODEL_ORDER: BotModel[] = ['haiku', 'sonnet', 'opus'];
export const DEFAULT_CHAT_MODEL: BotModel = 'sonnet';

const round4 = (value: number) => Math.round(value * 1e4) / 1e4;

/** One of the three ids, else null (the caller then uses the chat's model or the default). */
export function chatModelOf(raw: unknown): BotModel | null {
  return raw === 'haiku' || raw === 'sonnet' || raw === 'opus' ? raw : null;
}

/** A plan run's cap in AI dollars: the model's plan cap plus the pictures. */
export function planCapFor(model: BotModel, pictures = 0): number {
  const caps = CHAT_MODELS[model];
  return round4(caps.planCapUsd + Math.max(0, pictures) * caps.pictureCapUsd);
}

/** An apply run's cap in AI dollars: the model's apply cap plus the pictures (the apply reads them again). */
export function applyCapFor(model: BotModel, pictures = 0): number {
  const caps = CHAT_MODELS[model];
  return round4(caps.applyCapUsd + Math.max(0, pictures) * caps.pictureCapUsd);
}

/** The likely AI cost of a model compared with Balanced (for the apply estimate). */
export function costFactor(model: BotModel): number {
  return CHAT_MODELS[model].planCapUsd / CHAT_MODELS.sonnet.planCapUsd;
}

/** What the view sends (ChatView.models): each model with its caps in AI dollars. */
export function chatModelOptions(): Array<{ id: BotModel; planAiUsd: number; applyAiUsd: number; pictureAiUsd: number }> {
  return CHAT_MODEL_ORDER.map((id) => ({ id, planAiUsd: CHAT_MODELS[id].planCapUsd, applyAiUsd: CHAT_MODELS[id].applyCapUsd, pictureAiUsd: CHAT_MODELS[id].pictureCapUsd }));
}
