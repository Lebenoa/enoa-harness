/** Locale bundles for the context compaction settings page. */

import type { SettingsFormLabels } from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Locale keys the page renders. */
export type CompactionSettingsLocaleKey =
  | 'title' | 'description'
  | 'thresholdRatio' | 'thresholdRatioHint'
  | 'headroomTokens' | 'headroomTokensHint'
  | 'retainRatio' | 'retainRatioHint'
  | 'retainTokens' | 'retainTokensHint'
  | 'maxTokens' | 'maxTokensHint'
  | 'compactionRetries' | 'compactionRetriesHint'
  | 'maxOverflowRetries' | 'maxOverflowRetriesHint'
  | 'overridden' | 'reset' | 'readOnly' | 'unavailable'
  | 'save' | 'saving' | 'saveFailed' | 'invalidNumber'

/** English copy. */
export const en: Record<CompactionSettingsLocaleKey, string> = {
  title: 'Context compaction',
  description: 'Control when older conversation history is summarized to free context.',
  thresholdRatio: 'Pressure threshold',
  thresholdRatioHint: 'Fraction of the context window where compaction begins (0–1).',
  headroomTokens: 'Headroom',
  headroomTokensHint: 'Extra tokens reserved beyond the output reservation; lower this to compact later on small windows.',
  retainRatio: 'Retained tail (fraction)',
  retainRatioHint: 'Recent conversation kept verbatim as a fraction of the message budget.',
  retainTokens: 'Retained tail (tokens)',
  retainTokensHint: 'Recent conversation kept verbatim as an absolute token budget; overrides the fraction.',
  maxTokens: 'Summary output cap',
  maxTokensHint: 'Generation cap for the auxiliary summarization request.',
  compactionRetries: 'Pressure retries',
  compactionRetriesHint: 'Extra condensation attempts while pressure stays above the threshold.',
  maxOverflowRetries: 'Overflow retries',
  maxOverflowRetriesHint: 'Extra attempts after a confirmed context-window overflow; 0 disables recovery.',
  overridden: 'Overridden',
  reset: 'Reset to default',
  readOnly: 'This deployment stores settings read-only.',
  unavailable: 'This plugin is not loaded, so it cannot be configured right now.',
  save: 'Save',
  saving: 'Saving…',
  saveFailed: 'The deployment did not accept these values; they were left for you to correct.',
  invalidNumber: 'Enter a number, or leave blank to use the default.',
}

/** Simplified Chinese copy. */
export const zh: Record<CompactionSettingsLocaleKey, string> = {
  title: '上下文压缩',
  description: '控制何时将较早的对话历史摘要化以释放上下文。',
  thresholdRatio: '压力阈值',
  thresholdRatioHint: '上下文窗口的占比，达到该比例时开始压缩（0–1）。',
  headroomTokens: '预留余量',
  headroomTokensHint: '在输出预留之外额外保留的 token；小窗口下调低此值可推迟压缩。',
  retainRatio: '保留尾部（比例）',
  retainRatioHint: '按消息预算的比例原样保留最近的对话。',
  retainTokens: '保留尾部（token 数）',
  retainTokensHint: '按绝对 token 预算原样保留最近的对话；设置后覆盖比例。',
  maxTokens: '摘要输出上限',
  maxTokensHint: '辅助摘要请求的生成上限。',
  compactionRetries: '压力重试',
  compactionRetriesHint: '压力仍高于阈值时的额外压缩尝试次数。',
  maxOverflowRetries: '溢出重试',
  maxOverflowRetriesHint: '确认上下文溢出后的额外尝试次数；0 表示禁用恢复。',
  overridden: '已覆盖',
  reset: '恢复默认',
  readOnly: '本部署的设置为只读。',
  unavailable: '该插件当前未加载，暂时无法配置。',
  save: '保存',
  saving: '保存中…',
  saveFailed: '本部署没有接受这些值，已保留供你修改。',
  invalidNumber: '请填数字；留空表示使用默认值。',
}

/**
 * The form frame's copy, read from this page's dictionary.
 * @param t - the page's locale reader.
 * @returns the labels the shared settings form renders.
 */
export function formLabels(t: (key: CompactionSettingsLocaleKey) => string): SettingsFormLabels {
  return { unavailable: t('unavailable'), readOnly: t('readOnly'), saveFailed: t('saveFailed'), save: t('save'), saving: t('saving') }
}

/** Japanese copy, checked against the English keys. */
export const ja = {
  'title': 'コンテキスト圧縮',
  'description': '古い会話履歴をいつ要約してコンテキストを解放するかを制御します。',
  'thresholdRatio': '圧力しきい値',
  'thresholdRatioHint': '圧縮を開始するコンテキストウィンドウの割合（0〜1）。',
  'headroomTokens': 'ヘッドルーム',
  'headroomTokensHint': '出力予約に加えて確保する追加トークン。小さいウィンドウでは下げると圧縮が遅くなります。',
  'retainRatio': '保持テール（割合）',
  'retainRatioHint': 'メッセージ予算に対する割合で最近の会話をそのまま保持します。',
  'retainTokens': '保持テール（トークン）',
  'retainTokensHint': '絶対トークン予算で最近の会話をそのまま保持します。設定すると割合より優先されます。',
  'maxTokens': '要約出力上限',
  'maxTokensHint': '補助的な要約リクエストの生成上限。',
  'compactionRetries': '圧力リトライ',
  'compactionRetriesHint': '圧力がしきい値を超え続けた場合の追加圧縮試行回数。',
  'maxOverflowRetries': 'オーバーフローリトライ',
  'maxOverflowRetriesHint': 'コンテキストウィンドウ超過が確認された後の追加試行回数。0 で回復を無効化。',
  'overridden': '上書き済み',
  'reset': 'デフォルトにリセット',
  'readOnly': 'このデプロイメントでは設定は読み取り専用で保存されます。',
  'unavailable': 'このプラグインは読み込まれていないため、現在設定できません。',
  'save': '保存',
  'saving': '保存中…',
  'saveFailed': 'デプロイがこれらの値を受け付けませんでした。修正のために残されています。',
  'invalidNumber': '数値を入力するか、空欄のままにするとデフォルトが使用されます。',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = {
  title: 'Compacción de contexto',
  description: 'Controle cuándo se resume el historial de conversación para liberar contexto.',
  thresholdRatio: 'Umbral de presión',
  thresholdRatioHint: 'Fracción de la ventana de contexto donde comienza la compacción (0–1).',
  headroomTokens: 'Margen',
  headroomTokensHint: 'Tokens adicionales reservados además de la reserva de salida; redúzcalo para comprimir más tarde en ventanas pequeñas.',
  retainRatio: 'Cola conservada (fracción)',
  retainRatioHint: 'Conversación reciente conservada textualmente como fracción del presupuesto de mensajes.',
  retainTokens: 'Cola conservada (tokens)',
  retainTokensHint: 'Conversación reciente conservada textualmente como presupuesto absoluto de tokens; anula la fracción.',
  maxTokens: 'Límite de salida del resumen',
  maxTokensHint: 'Límite de generación para la solicitud auxiliar de resumen.',
  compactionRetries: 'Reintentos por presión',
  compactionRetriesHint: 'Intentos de condensación adicionales mientras la presión siga sobre el umbral.',
  maxOverflowRetries: 'Reintentos por desbordamiento',
  maxOverflowRetriesHint: 'Intentos adicionales tras un desbordamiento confirmado de la ventana de contexto; 0 desactiva la recuperación.',
  overridden: 'Anulado',
  reset: 'Restablecer los valores predeterminados',
  readOnly: 'Esta implementación almacena configuraciones de solo lectura.',
  unavailable: 'Este complemento no está cargado, por lo que no se puede configurar en este momento.',
  save: 'Guardar',
  saving: 'Guardando…',
  saveFailed: 'El despliegue no aceptó estos valores; quedaron para que usted los corrigiera.',
  invalidNumber: 'Ingrese un número o déjelo en blanco para usar el valor predeterminado.',
} satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = {
  title: 'Compaction du contexte',
  description: 'Contrôlez quand l’historique de conversation est résumé pour libérer du contexte.',
  thresholdRatio: 'Seuil de pression',
  thresholdRatioHint: 'Fraction de la fenêtre de contexte où la compaction commence (0–1).',
  headroomTokens: 'Marge',
  headroomTokensHint: 'Tokens supplémentaires réservés au-delà de la réservation de sortie ; réduisez cette valeur pour compacter plus tard sur les petites fenêtres.',
  retainRatio: 'Queue conservée (fraction)',
  retainRatioHint: 'Conversation récente conservée telle quelle en fraction du budget de messages.',
  retainTokens: 'Queue conservée (tokens)',
  retainTokensHint: 'Conversation récente conservée telle quelle en budget de tokens absolu ; remplace la fraction.',
  maxTokens: 'Plafond de sortie du résumé',
  maxTokensHint: 'Plafond de génération de la requête de résumé auxiliaire.',
  compactionRetries: 'Nouvelles tentatives (pression)',
  compactionRetriesHint: 'Tentatives de condensation supplémentaires tant que la pression reste au-dessus du seuil.',
  maxOverflowRetries: 'Nouvelles tentatives (débordement)',
  maxOverflowRetriesHint: 'Tentatives supplémentaires après un débordement confirmé de la fenêtre de contexte ; 0 désactive la récupération.',
  overridden: 'Remplacé',
  reset: 'Réinitialiser aux valeurs par défaut',
  readOnly: 'Ce déploiement stocke les paramètres en lecture seule.',
  unavailable: "Ce plugin n'est pas chargé, il ne peut donc pas être configuré pour le moment.",
  save: 'Enregistrer',
  saving: 'Enregistrement…',
  saveFailed: "Le déploiement n'a pas accepté ces valeurs ; ils vous ont été laissés à corriger.",
  invalidNumber: 'Entrez un numéro ou laissez ce champ vide pour utiliser la valeur par défaut.',
} satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = {
  title: 'Kontextkompaktierung',
  description: 'Steuern Sie, wann ältere Unterhaltungshistorie zusammengefasst wird, um Kontext freizugeben.',
  thresholdRatio: 'Druckschwelle',
  thresholdRatioHint: 'Anteil des Kontextfensters, ab dem die Kompaktierung beginnt (0–1).',
  headroomTokens: 'Reserve',
  headroomTokensHint: 'Zusätzliche Tokens jenseits der Ausgabereserve; kleiner wählen, um auf kleinen Fenstern später zu komprimieren.',
  retainRatio: 'Behaltener Schwanz (Anteil)',
  retainRatioHint: 'Kürzliche Unterhaltung bleibt anteilig zum Nachrichtenbudget wörtlich erhalten.',
  retainTokens: 'Behaltener Schwanz (Tokens)',
  retainTokensHint: 'Kürzliche Unterhaltung bleibt als absolutes Tokenbudget wörtlich erhalten; übersteuert den Anteil.',
  maxTokens: 'Zusammenfassungsausgabelimit',
  maxTokensHint: 'Erzeugungslimit für die Hilfsanfrage zur Zusammenfassung.',
  compactionRetries: 'Druck-Wiederholungen',
  compactionRetriesHint: 'Zusätzliche Kondensierungsversuche, solange der Druck über der Schwelle bleibt.',
  maxOverflowRetries: 'Überlauf-Wiederholungen',
  maxOverflowRetriesHint: 'Zusätzliche Versuche nach einem bestätigten Kontextfensterüberlauf; 0 deaktiviert die Wiederherstellung.',
  overridden: 'Überschrieben',
  reset: 'Auf Standard zurücksetzen',
  readOnly: 'Diese Bereitstellung speichert Einstellungen schreibgeschützt.',
  unavailable: 'Dieses Plugin ist nicht geladen und kann daher derzeit nicht konfiguriert werden.',
  save: 'Speichern',
  saving: 'Speichern…',
  saveFailed: 'Die Bereitstellung hat diese Werte nicht akzeptiert. Sie mussten sie korrigieren.',
  invalidNumber: 'Geben Sie eine Zahl ein oder lassen Sie das Feld leer, um den Standardwert zu verwenden.',
} satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = {
  title: 'Сжатие контекста',
  description: 'Управляйте тем, когда старая история разговора суммируется для освобождения контекста.',
  thresholdRatio: 'Порог давления',
  thresholdRatioHint: 'Доля окна контекста, при которой начинается сжатие (0–1).',
  headroomTokens: 'Резерв',
  headroomTokensHint: 'Дополнительные токены сверх резерва вывода; уменьшите, чтобы сжимать позже на малых окнах.',
  retainRatio: 'Сохраняемый хвост (доля)',
  retainRatioHint: 'Недавний разговор сохраняется дословно как доля бюджета сообщений.',
  retainTokens: 'Сохраняемый хвост (токены)',
  retainTokensHint: 'Недавний разговор сохраняется дословно как абсолютный бюджет токенов; переопределяет долю.',
  maxTokens: 'Лимит вывода сводки',
  maxTokensHint: 'Лимит генерации для вспомогательного запроса суммаризации.',
  compactionRetries: 'Повторы при давлении',
  compactionRetriesHint: 'Дополнительные попытки сжатия, пока давление остаётся выше порога.',
  maxOverflowRetries: 'Повторы при переполнении',
  maxOverflowRetriesHint: 'Дополнительные попытки после подтверждённого переполнения окна контекста; 0 отключает восстановление.',
  overridden: 'Переопределено',
  reset: 'Сбросить настройки по умолчанию',
  readOnly: 'В этом развертывании параметры сохраняются только для чтения.',
  unavailable: 'Этот плагин не загружен, поэтому его невозможно настроить прямо сейчас.',
  save: 'Сохранить',
  saving: 'Сохранение…',
  saveFailed: 'Развертывание не приняло эти значения; их оставили вам на исправление.',
  invalidNumber: 'Введите число или оставьте поле пустым, чтобы использовать значение по умолчанию.',
} satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = {
  title: 'Compactação de contexto',
  description: 'Controle quando o histórico de conversa é resumido para liberar contexto.',
  thresholdRatio: 'Limite de pressão',
  thresholdRatioHint: 'Fração da janela de contexto em que a compactação começa (0–1).',
  headroomTokens: 'Folga',
  headroomTokensHint: 'Tokens extras reservados além da reserva de saída; reduza para compactar mais tarde em janelas pequenas.',
  retainRatio: 'Cauda retida (fração)',
  retainRatioHint: 'Conversa recente mantida verbatim como fração do orçamento de mensagens.',
  retainTokens: 'Cauda retida (tokens)',
  retainTokensHint: 'Conversa recente mantida verbatim como orçamento absoluto de tokens; substitui a fração.',
  maxTokens: 'Limite de saída do resumo',
  maxTokensHint: 'Limite de geração para a solicitação auxiliar de resumo.',
  compactionRetries: 'Tentativas por pressão',
  compactionRetriesHint: 'Tentativas extras de condensação enquanto a pressão permanecer acima do limite.',
  maxOverflowRetries: 'Tentativas por estouro',
  maxOverflowRetriesHint: 'Tentativas extras após um estouro confirmado da janela de contexto; 0 desativa a recuperação.',
  overridden: 'Substituído',
  reset: 'Redefinir para o padrão',
  readOnly: 'Esta implantação armazena configurações somente leitura.',
  unavailable: 'Este plugin não está carregado, portanto não pode ser configurado agora.',
  save: 'Salvar',
  saving: 'Salvando…',
  saveFailed: 'A implantação não aceitou esses valores; eles foram deixados para você corrigir.',
  invalidNumber: 'Insira um número ou deixe em branco para usar o padrão.',
} satisfies Record<keyof typeof en, string>
