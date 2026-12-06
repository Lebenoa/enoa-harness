/** Locale bundles for the Web access settings page. */

import type { SettingsFormLabels } from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Locale keys the page renders. */
export type WebAccessSettingsLocaleKey =
  | 'title' | 'description' | 'appliesNote'
  | 'advertisedUrlTitle' | 'advertisedUrlLabel' | 'advertisedUrlHint' | 'advertisedUrlPlaceholder'
  | 'trustedHostsTitle' | 'trustedHostsLabel' | 'trustedHostsHint' | 'trustedHostsPlaceholder'
  | 'overridden' | 'reset' | 'readOnly' | 'unavailable'
  | 'save' | 'saving' | 'saveFailed' | 'invalidUrl' | 'invalidHosts'

/** English copy. */
export const en: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Web access',
  description: 'Set the address this GUI advertises and the request authorities its API accepts.',
  appliesNote: 'Saving writes the profile patch and applies to the running Host immediately. The URL printed at startup does not change.',
  advertisedUrlTitle: 'Advertised URL',
  advertisedUrlLabel: 'Advertised URL',
  advertisedUrlHint: 'The public HTTP(S) root this GUI advertises, such as https://app.example/. Leave empty to advertise the listener address.',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: 'Trusted hosts',
  trustedHostsLabel: 'Trusted hosts',
  trustedHostsHint: 'Host names or host:port authorities whose browser requests the API accepts, separated by commas. Loopback and the listener address are always accepted.',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: 'Overridden',
  reset: 'Reset',
  readOnly: 'This deployment does not allow settings writes.',
  unavailable: 'This setting is not available in the current deployment.',
  save: 'Save',
  saving: 'Saving…',
  saveFailed: 'The Host refused the change. Check the values and try again.',
  invalidUrl: 'Enter an absolute http or https URL with a host.',
  invalidHosts: 'Enter host or host:port values separated by commas.',
}

/**
 * Form-frame copy derived from this page's dictionary.
 * @param t - the page dictionary this frame derives its copy from.
 * @returns the five form-frame labels for this page.
 */
export function formLabels(t: (key: WebAccessSettingsLocaleKey) => string): SettingsFormLabels {
  return { unavailable: t('unavailable'), readOnly: t('readOnly'), saveFailed: t('saveFailed'), save: t('save'), saving: t('saving') }
}

/** Simplified Chinese copy. */
export const zh: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Web 访问',
  description: '设置此界面对外公告的地址，以及其 API 接受的请求授权。',
  appliesNote: '保存会写入 profile patch，并立即对运行中的 Host 生效。启动时打印的 URL 不会改变。',
  advertisedUrlTitle: '对外地址',
  advertisedUrlLabel: '对外地址',
  advertisedUrlHint: '此界面对外公告的公开 HTTP(S) 根地址，例如 https://app.example/。留空则使用监听地址。',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: '可信主机',
  trustedHostsLabel: '可信主机',
  trustedHostsHint: 'API 接受的浏览器请求主机名或 host:port 授权，用逗号分隔。回环地址和监听地址始终被接受。',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: '已覆盖',
  reset: '重置',
  readOnly: '当前部署不允许写入设置。',
  unavailable: '当前部署不提供此设置。',
  save: '保存',
  saving: '正在保存…',
  saveFailed: 'Host 拒绝了此次修改，请检查取值后重试。',
  invalidUrl: '请输入带主机名的绝对 http 或 https URL。',
  invalidHosts: '请输入以逗号分隔的 host 或 host:port。',
}

/** Japanese copy. */
export const ja: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Web アクセス',
  description: 'この GUI が公開するアドレスと、API が受け入れるリクエスト権限を設定します。',
  appliesNote: '保存するとプロファイルパッチに書き込まれ、実行中の Host にすぐ反映されます。起動時に表示された URL は変わりません。',
  advertisedUrlTitle: '公開 URL',
  advertisedUrlLabel: '公開 URL',
  advertisedUrlHint: 'この GUI が公開する HTTP(S) ルート（例: https://app.example/）。空欄ならリスナーアドレスを使用します。',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: '信頼するホスト',
  trustedHostsLabel: '信頼するホスト',
  trustedHostsHint: 'API が受け入れるホスト名または host:port の権限をカンマ区切りで指定します。ループバックとリスナーアドレスは常に受け入れられます。',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: '上書き済み',
  reset: 'リセット',
  readOnly: 'このデプロイでは設定を書き込めません。',
  unavailable: 'この設定は現在のデプロイでは利用できません。',
  save: '保存',
  saving: '保存中…',
  saveFailed: 'Host が変更を拒否しました。値を確認して再試行してください。',
  invalidUrl: 'ホスト名を含む絶対 http(s) URL を入力してください。',
  invalidHosts: 'host または host:port をカンマ区切りで入力してください。',
}

/** Spanish copy. */
export const es: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Acceso web',
  description: 'Configura la dirección que anuncia esta interfaz y las autoridades de solicitud que acepta su API.',
  appliesNote: 'Guardar escribe el parche del perfil y se aplica al Host en ejecución de inmediato. La URL impresa al arrancar no cambia.',
  advertisedUrlTitle: 'URL anunciada',
  advertisedUrlLabel: 'URL anunciada',
  advertisedUrlHint: 'Raíz HTTP(S) pública que anuncia esta interfaz, por ejemplo https://app.example/. Déjala vacía para anunciar la dirección del listener.',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: 'Hosts de confianza',
  trustedHostsLabel: 'Hosts de confianza',
  trustedHostsHint: 'Nombres de host o autoridades host:puerto cuyas solicitudes del navegador acepta la API, separados por comas. Loopback y la dirección del listener siempre se aceptan.',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: 'Anulado',
  reset: 'Restablecer',
  readOnly: 'Este despliegue no permite escribir ajustes.',
  unavailable: 'Este ajuste no está disponible en el despliegue actual.',
  save: 'Guardar',
  saving: 'Guardando…',
  saveFailed: 'El Host rechazó el cambio. Revisa los valores e inténtalo de nuevo.',
  invalidUrl: 'Introduce una URL http o https absoluta con host.',
  invalidHosts: 'Introduce valores host o host:puerto separados por comas.',
}

/** French copy. */
export const fr: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Accès web',
  description: 'Définissez l’adresse annoncée par cette interface et les autorités de requête acceptées par son API.',
  appliesNote: 'L’enregistrement écrit le correctif du profil et s’applique immédiatement à l’hôte en cours d’exécution. L’URL affichée au démarrage ne change pas.',
  advertisedUrlTitle: 'URL annoncée',
  advertisedUrlLabel: 'URL annoncée',
  advertisedUrlHint: 'Racine HTTP(S) publique annoncée par cette interface, par exemple https://app.example/. Laissez vide pour annoncer l’adresse d’écoute.',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: 'Hôtes de confiance',
  trustedHostsLabel: 'Hôtes de confiance',
  trustedHostsHint: 'Noms d’hôte ou autorités hôte:port dont les requêtes du navigateur sont acceptées par l’API, séparés par des virgules. La boucle locale et l’adresse d’écoute sont toujours acceptées.',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: 'Remplacé',
  reset: 'Réinitialiser',
  readOnly: 'Ce déploiement n’autorise pas l’écriture des paramètres.',
  unavailable: 'Ce paramètre n’est pas disponible dans ce déploiement.',
  save: 'Enregistrer',
  saving: 'Enregistrement…',
  saveFailed: 'L’hôte a refusé la modification. Vérifiez les valeurs et réessayez.',
  invalidUrl: 'Saisissez une URL http ou https absolue avec un hôte.',
  invalidHosts: 'Saisissez des valeurs hôte ou hôte:port séparées par des virgules.',
}

/** German copy. */
export const de: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Webzugriff',
  description: 'Legen Sie die angekündigte Adresse dieser Oberfläche und die von ihrer API akzeptierten Anfrage-Autoritäten fest.',
  appliesNote: 'Speichern schreibt den Profil-Patch und gilt sofort für den laufenden Host. Die beim Start ausgegebene URL ändert sich nicht.',
  advertisedUrlTitle: 'Angekündigte URL',
  advertisedUrlLabel: 'Angekündigte URL',
  advertisedUrlHint: 'Öffentliche HTTP(S)-Wurzel, die diese Oberfläche ankündigt, z. B. https://app.example/. Leer lassen, um die Listener-Adresse anzukündigen.',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: 'Vertrauenswürdige Hosts',
  trustedHostsLabel: 'Vertrauenswürdige Hosts',
  trustedHostsHint: 'Hostnamen oder host:port-Autoritäten, deren Browseranfragen die API akzeptiert, durch Kommas getrennt. Loopback und die Listener-Adresse werden immer akzeptiert.',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: 'Überschrieben',
  reset: 'Zurücksetzen',
  readOnly: 'Diese Bereitstellung erlaubt keine Einstellungs-Schreibvorgänge.',
  unavailable: 'Diese Einstellung ist in der aktuellen Bereitstellung nicht verfügbar.',
  save: 'Speichern',
  saving: 'Wird gespeichert…',
  saveFailed: 'Der Host hat die Änderung abgelehnt. Prüfen Sie die Werte und versuchen Sie es erneut.',
  invalidUrl: 'Geben Sie eine absolute http- oder https-URL mit Host an.',
  invalidHosts: 'Geben Sie host- oder host:port-Werte durch Kommas getrennt ein.',
}

/** Russian copy. */
export const ru: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Веб-доступ',
  description: 'Задайте адрес, который объявляет этот интерфейс, и authority запросов, которые принимает его API.',
  appliesNote: 'Сохранение записывает патч профиля и сразу применяется к работающему Host. URL, напечатанный при запуске, не меняется.',
  advertisedUrlTitle: 'Объявляемый URL',
  advertisedUrlLabel: 'Объявляемый URL',
  advertisedUrlHint: 'Публичный корень HTTP(S), который объявляет этот интерфейс, например https://app.example/. Оставьте пустым, чтобы объявлять адрес прослушивания.',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: 'Доверенные узлы',
  trustedHostsLabel: 'Доверенные узлы',
  trustedHostsHint: 'Имена узлов или authority вида host:port, запросы браузера к которым принимает API, через запятую. Loopback и адрес прослушивания принимаются всегда.',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: 'Переопределено',
  reset: 'Сбросить',
  readOnly: 'Это развёртывание не разрешает запись настроек.',
  unavailable: 'Эта настройка недоступна в текущем развёртывании.',
  save: 'Сохранить',
  saving: 'Сохранение…',
  saveFailed: 'Host отклонил изменение. Проверьте значения и повторите попытку.',
  invalidUrl: 'Введите абсолютный URL http или https с именем узла.',
  invalidHosts: 'Введите значения host или host:port через запятую.',
}

/** Portuguese copy. */
export const pt: Record<WebAccessSettingsLocaleKey, string> = {
  title: 'Acesso web',
  description: 'Defina o endereço anunciado por esta interface e as autoridades de requisição que a API aceita.',
  appliesNote: 'Salvar grava o patch do perfil e se aplica imediatamente ao Host em execução. A URL impressa na inicialização não muda.',
  advertisedUrlTitle: 'URL anunciada',
  advertisedUrlLabel: 'URL anunciada',
  advertisedUrlHint: 'Raiz HTTP(S) pública anunciada por esta interface, por exemplo https://app.example/. Deixe vazio para anunciar o endereço do listener.',
  advertisedUrlPlaceholder: 'https://app.example/',
  trustedHostsTitle: 'Hosts confiáveis',
  trustedHostsLabel: 'Hosts confiáveis',
  trustedHostsHint: 'Nomes de host ou autoridades host:porta cujas requisições do navegador a API aceita, separados por vírgulas. Loopback e o endereço do listener são sempre aceitos.',
  trustedHostsPlaceholder: 'app.example, lab.internal:3080',
  overridden: 'Substituído',
  reset: 'Redefinir',
  readOnly: 'Esta implantação não permite gravar configurações.',
  unavailable: 'Esta configuração não está disponível na implantação atual.',
  save: 'Salvar',
  saving: 'Salvando…',
  saveFailed: 'O Host recusou a alteração. Verifique os valores e tente novamente.',
  invalidUrl: 'Informe uma URL http ou https absoluta com host.',
  invalidHosts: 'Informe valores host ou host:porta separados por vírgulas.',
}
