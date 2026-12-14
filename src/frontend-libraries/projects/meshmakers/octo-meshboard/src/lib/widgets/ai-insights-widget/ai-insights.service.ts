import { Injectable } from '@angular/core';
import { AnyWidgetConfig, KpiWidgetConfig, GaugeWidgetConfig } from '../../models/meshboard.models';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the built-in AI insights: keys `MM.OCTO_MESHBOARD.AI_INSIGHTS.<member>`. */
export const AI_INSIGHTS_I18N_AREA = 'AI_INSIGHTS';
/** English defaults of the simulated and fallback insights (mirrored in i18n/en.json). */
export const DEFAULT_AI_INSIGHTS_MESSAGES = {
  defaultTitle: 'Insight',
  peakLoadTitle: 'Peak load forecast',
  peakLoadDescription: 'Based on the current load profile, the 3,000 kW limit is expected to be reached at 14:30. Shedding the HVAC load by 30% is recommended.',
  pvTitle: 'PV optimisation possible',
  pvMorningDescription: 'Weather forecast: sunny until 16:00. Start energy-intensive processes now to use the expected PV feed-in of 810 kW.',
  pvAfternoonDescription: 'PV feed-in drops from 16:00. Charge the battery storage to 80% while surplus is available.',
  compressorTitle: 'Compressor C3 abnormal',
  compressorDescription: 'Consumption is 18% above the 30-day average at the same utilisation. Possible cause: worn seals or pressure loss. Maintenance recommended.',
  co2Title: 'CO2 budget on schedule',
  co2Description: 'With 489 t of a 680 t budget (72%) and 9 months remaining, consumption is 4% below plan. Certificate purchases can be postponed.',
  unavailableTitle: 'Analysis not available',
  unavailableDescription: 'The AI analysis could not be run. Please check the API key in the widget settings.',
};

/**
 * Translation area of the default AI prompt: keys `MM.OCTO_MESHBOARD.AI_INSIGHTS_PROMPT.<member>`.
 * The default prompt is resolved at request time in the UI language and asks the AI to answer in it;
 * a prompt the user entered (`systemPrompt` of the widget) is sent as entered.
 */
export const AI_INSIGHTS_PROMPT_I18N_AREA = 'AI_INSIGHTS_PROMPT';
/** English defaults of the AI prompt (mirrored in i18n/en.json); `{domain}` and `{maxInsights}` are filled in. */
export const DEFAULT_AI_INSIGHTS_PROMPT_MESSAGES = {
  defaultDomainContext: 'energy management',
  defaultSystemPrompt: 'You are an AI advisor for an industrial {domain} dashboard.\n' +
    'Analyze the provided dashboard data and generate actionable insights.\n' +
    'Respond ONLY with a JSON array of insight objects. Each object has:\n' +
    '- "title": short headline (max 8 words, in English)\n' +
    '- "description": actionable recommendation (1-2 sentences, in English)\n' +
    '- "severity": one of "info", "warning", "success", "critical"\n' +
    '\n' +
    'Focus on energy efficiency, cost savings, anomalies, and optimization opportunities.\n' +
    'Return at most {maxInsights} insights. No markdown, no explanation, only the JSON array.',
};

/** What the default prompt depends on besides the language. */
export interface AiInsightPromptOptions {
  /** Domain context of the widget; unset or the English default = the default domain in the UI language */
  domainContext?: string;
  /** Max insights to ask for (default 4) */
  maxInsights?: number;
}

/** A member of {@link DEFAULT_AI_INSIGHTS_MESSAGES}. */
export type AiInsightTextKey = Extract<keyof typeof DEFAULT_AI_INSIGHTS_MESSAGES, string>;

export interface AiInsight {
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'success' | 'critical';
  /** Built-in title: shown in the host language instead of `title` (which holds the English text). */
  titleKey?: AiInsightTextKey;
  /** Built-in description: shown in the host language instead of `description`. */
  descriptionKey?: AiInsightTextKey;
}

/** The AI API answered with an error status; the widget shows it in a translated frame. */
export class AiInsightsApiError extends Error {
  constructor(readonly status: number) {
    // i18n-raw-ok: technical message for logs; the widget shows its own translated text
    super(`Claude API error: ${status}`);
    this.name = 'AiInsightsApiError';
  }
}

/** A built-in insight in English with its text keys, so the widget shows it in the host language. */
function builtInInsight(titleKey: AiInsightTextKey, descriptionKey: AiInsightTextKey, severity: AiInsight['severity']): AiInsight {
  return {
    title: DEFAULT_AI_INSIGHTS_MESSAGES[titleKey],
    description: DEFAULT_AI_INSIGHTS_MESSAGES[descriptionKey],
    severity,
    titleKey,
    descriptionKey
  };
}

export interface AiInsightContext {
  apiKey?: string;
  model?: string;
  systemPrompt?: string;
  maxInsights?: number;
  domainContext?: string;
  widgetSummaries: WidgetContextSummary[];
}

interface WidgetContextSummary {
  title: string;
  type: string;
  dataPoints: { label: string; value: string }[];
}

@Injectable({ providedIn: 'root' })
export class AiInsightsService {
  /** The prompt texts in the UI language; read at request time, so a language switch applies to the next request. */
  private readonly promptTexts = injectMeshBoardTexts(AI_INSIGHTS_PROMPT_I18N_AREA, DEFAULT_AI_INSIGHTS_PROMPT_MESSAGES);

  /**
   * The default system prompt in the current UI language (the German prompt asks for a German answer).
   * A domain context that is unset or still the English default is replaced by the default domain in
   * that language; a domain the user entered is used as entered.
   */
  defaultSystemPrompt(options: AiInsightPromptOptions = {}): string {
    const texts = this.promptTexts();
    const domain = options.domainContext?.trim();
    return formatMeshBoardMessage(texts.defaultSystemPrompt, {
      domain: !domain || domain === DEFAULT_AI_INSIGHTS_PROMPT_MESSAGES.defaultDomainContext ? texts.defaultDomainContext : domain,
      maxInsights: options.maxInsights ?? 4
    });
  }

  /**
   * True when `prompt` sets no prompt of its own: empty, or the default prompt of the current
   * language (e.g. the default copied into the field unchanged). Such a prompt is not stored.
   */
  isDefaultSystemPrompt(prompt: string | null | undefined, options: AiInsightPromptOptions = {}): boolean {
    const text = prompt?.trim();
    return !text || text === this.defaultSystemPrompt(options).trim();
  }

  async generateInsights(context: AiInsightContext): Promise<AiInsight[]> {
    if (context.apiKey) {
      return this.callClaudeApi(context);
    }
    return this.getSimulatedInsights(context);
  }

  gatherWidgetContext(widgets: AnyWidgetConfig[]): WidgetContextSummary[] {
    return widgets
      .filter(w => w.type !== 'aiInsights')
      .map(w => this.extractWidgetSummary(w))
      .filter(s => s.dataPoints.length > 0 || s.type !== 'unknown');
  }

  private extractWidgetSummary(widget: AnyWidgetConfig): WidgetContextSummary {
    const summary: WidgetContextSummary = {
      title: widget.title,
      type: widget.type,
      dataPoints: []
    };

    if (widget.type === 'kpi') {
      const kpi = widget as KpiWidgetConfig;
      if (kpi.staticValue) {
        summary.dataPoints.push({ label: 'value', value: `${kpi.staticValue}${kpi.suffix ?? ''}` });
      }
      if (kpi.comparisonText) {
        summary.dataPoints.push({ label: 'comparison', value: kpi.comparisonText });
      }
    }

    if (widget.type === 'gauge') {
      const gauge = widget as GaugeWidgetConfig;
      if (gauge.valueAttribute) {
        summary.dataPoints.push({ label: 'attribute', value: gauge.valueAttribute });
      }
    }

    return summary;
  }

  private async callClaudeApi(context: AiInsightContext): Promise<AiInsight[]> {
    const systemPrompt = context.systemPrompt?.trim() ? context.systemPrompt : this.defaultSystemPrompt(context);
    const userMessage = this.buildUserMessage(context);

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': context.apiKey!,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: context.model ?? 'claude-sonnet-4-20250514',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }]
      })
    });

    if (!response.ok) {
      throw new AiInsightsApiError(response.status);
    }

    const data = await response.json();
    const text = data.content?.[0]?.text ?? '';
    return this.parseInsightsFromResponse(text, context.maxInsights ?? 4);
  }

  private buildUserMessage(context: AiInsightContext): string {
    const widgetData = context.widgetSummaries.map(w => ({
      widget: w.title,
      type: w.type,
      data: w.dataPoints
    }));
    return `Current dashboard state:\n${JSON.stringify(widgetData, null, 2)}`;
  }

  private parseInsightsFromResponse(text: string, maxInsights: number): AiInsight[] {
    try {
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (!jsonMatch) return this.fallbackInsights();

      const parsed = JSON.parse(jsonMatch[0]) as AiInsight[];
      return parsed.slice(0, maxInsights).map(i => ({
        title: i.title ?? DEFAULT_AI_INSIGHTS_MESSAGES.defaultTitle,
        ...(i.title ? {} : { titleKey: 'defaultTitle' as const }),
        description: i.description ?? '',
        severity: (['info', 'warning', 'success', 'critical'].includes(i.severity) ? i.severity : 'info') as AiInsight['severity']
      }));
    } catch {
      return this.fallbackInsights();
    }
  }

  private getSimulatedInsights(_context: AiInsightContext): AiInsight[] {
    const hour = new Date().getHours();
    return [
      builtInInsight('peakLoadTitle', 'peakLoadDescription', 'warning'),
      builtInInsight('pvTitle', hour < 14 ? 'pvMorningDescription' : 'pvAfternoonDescription', 'success'),
      builtInInsight('compressorTitle', 'compressorDescription', 'warning'),
      builtInInsight('co2Title', 'co2Description', 'success')
    ];
  }

  private fallbackInsights(): AiInsight[] {
    return [builtInInsight('unavailableTitle', 'unavailableDescription', 'info')];
  }
}
