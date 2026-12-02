/** Copy for the home migration panel. */
export const en = {
  panel: 'Home migration',
  bannerOffer: 'Bring {source} across',
  bannerDismiss: 'Not now',
  title: 'Bring your previous harness home across',
  intro: 'Copies sessions, credentials, attachments, plugins and profile rows into this home. The old home is only read, never changed.',
  source: 'From',
  target: 'Into',
  nothing: 'There is nothing to import from the previous home.',
  alreadyImported: 'Already imported on {when}.',
  stepCopy: 'Copy',
  stepSkip: 'Skip',
  absent: 'not in the previous home',
  exists: 'already present here',
  inUse: 'The previous home looks in use. Close the other harness, or copy anyway.',
  apply: 'Import now',
  force: 'Copy anyway',
  applying: 'Importing…',
  applied: 'Imported: {categories}.',
  failed: 'The import failed: {message}',
  unavailable: 'The previous home could not be read.',
  retry: 'Try again',
} as const

/** Chinese counterpart of the home migration dictionary. */
export const zh: Record<keyof typeof en, string> = {
  panel: '主目录迁移',
  bannerOffer: '迁移 {source}',
  bannerDismiss: '以后再说',
  title: '把上一个 harness 的主目录迁移过来',
  intro: '把会话、凭据、附件、插件和配置文件行复制到当前主目录。旧主目录只会被读取，不会被修改。',
  source: '来源',
  target: '目标',
  nothing: '上一个主目录中没有可迁移的内容。',
  alreadyImported: '已于 {when} 迁移。',
  stepCopy: '复制',
  stepSkip: '跳过',
  absent: '上一个主目录中不存在',
  exists: '当前已存在',
  inUse: '上一个主目录似乎正在被使用。请关闭另一个 harness，或仍然复制。',
  apply: '立即迁移',
  force: '仍然复制',
  applying: '正在迁移…',
  applied: '已迁移：{categories}。',
  failed: '迁移失败：{message}',
  unavailable: '无法读取上一个主目录。',
  retry: '重试',
}

/** Japanese counterpart of the home migration dictionary. */
export const ja: Record<keyof typeof en, string> = {
  panel: 'ホームの移行',
  bannerOffer: '{source} を引き継ぐ',
  bannerDismiss: '後で',
  title: '以前の harness のホームを引き継ぐ',
  intro: 'セッション、資格情報、添付、プラグイン、プロファイル行を現在のホームにコピーします。以前のホームは読み取りのみです。',
  source: '移行元',
  target: '移行先',
  nothing: '以前のホームに移行する内容はありません。',
  alreadyImported: '{when} に移行済みです。',
  stepCopy: 'コピー',
  stepSkip: 'スキップ',
  absent: '以前のホームにありません',
  exists: 'すでに存在します',
  inUse: '以前のホームは使用中のようです。もう一方の harness を終了するか、そのままコピーしてください。',
  apply: '今すぐ移行',
  force: 'そのままコピー',
  applying: '移行中…',
  applied: '移行しました：{categories}。',
  failed: '移行に失敗しました：{message}',
  unavailable: '以前のホームを読み取れませんでした。',
  retry: '再試行',
}

/** Spanish counterpart of the home migration dictionary. */
export const es: Record<keyof typeof en, string> = {
  panel: 'Migración del directorio',
  bannerOffer: 'Traer {source}',
  bannerDismiss: 'Ahora no',
  title: 'Trae el directorio del harness anterior',
  intro: 'Copia sesiones, credenciales, adjuntos, complementos y filas de perfil en este directorio. El anterior solo se lee.',
  source: 'Desde',
  target: 'Hacia',
  nothing: 'No hay nada que importar del directorio anterior.',
  alreadyImported: 'Ya se importó el {when}.',
  stepCopy: 'Copiar',
  stepSkip: 'Omitir',
  absent: 'no está en el directorio anterior',
  exists: 'ya está aquí',
  inUse: 'El directorio anterior parece en uso. Cierra el otro harness o copia de todos modos.',
  apply: 'Importar ahora',
  force: 'Copiar de todos modos',
  applying: 'Importando…',
  applied: 'Importado: {categories}.',
  failed: 'La importación falló: {message}',
  unavailable: 'No se pudo leer el directorio anterior.',
  retry: 'Reintentar',
}

/** French counterpart of the home migration dictionary. */
export const fr: Record<keyof typeof en, string> = {
  panel: 'Migration du dossier',
  bannerOffer: 'Reprendre {source}',
  bannerDismiss: 'Plus tard',
  title: 'Reprendre le dossier du harness précédent',
  intro: 'Copie les sessions, identifiants, pièces jointes, extensions et lignes de profil dans ce dossier. L’ancien est seulement lu.',
  source: 'Depuis',
  target: 'Vers',
  nothing: 'Rien à importer depuis le dossier précédent.',
  alreadyImported: 'Déjà importé le {when}.',
  stepCopy: 'Copier',
  stepSkip: 'Ignorer',
  absent: 'absent du dossier précédent',
  exists: 'déjà présent ici',
  inUse: 'Le dossier précédent semble utilisé. Fermez l’autre harness ou copiez quand même.',
  apply: 'Importer maintenant',
  force: 'Copier quand même',
  applying: 'Importation…',
  applied: 'Importé : {categories}.',
  failed: 'L’importation a échoué : {message}',
  unavailable: 'Le dossier précédent est illisible.',
  retry: 'Réessayer',
}

/** German counterpart of the home migration dictionary. */
export const de: Record<keyof typeof en, string> = {
  panel: 'Datenverzeichnis migrieren',
  bannerOffer: '{source} übernehmen',
  bannerDismiss: 'Jetzt nicht',
  title: 'Das Verzeichnis des vorherigen Harness übernehmen',
  intro: 'Kopiert Sitzungen, Zugangsdaten, Anhänge, Plugins und Profilzeilen hierher. Das alte Verzeichnis wird nur gelesen.',
  source: 'Von',
  target: 'Nach',
  nothing: 'Im vorherigen Verzeichnis gibt es nichts zu importieren.',
  alreadyImported: 'Bereits am {when} importiert.',
  stepCopy: 'Kopieren',
  stepSkip: 'Überspringen',
  absent: 'im vorherigen Verzeichnis nicht vorhanden',
  exists: 'hier bereits vorhanden',
  inUse: 'Das vorherige Verzeichnis scheint in Benutzung. Schließen Sie den anderen Harness oder kopieren Sie trotzdem.',
  apply: 'Jetzt importieren',
  force: 'Trotzdem kopieren',
  applying: 'Wird importiert…',
  applied: 'Importiert: {categories}.',
  failed: 'Der Import ist fehlgeschlagen: {message}',
  unavailable: 'Das vorherige Verzeichnis ist nicht lesbar.',
  retry: 'Erneut versuchen',
}

/** Russian counterpart of the home migration dictionary. */
export const ru: Record<keyof typeof en, string> = {
  panel: 'Перенос домашнего каталога',
  bannerOffer: 'Перенести {source}',
  bannerDismiss: 'Не сейчас',
  title: 'Перенести каталог предыдущего harness',
  intro: 'Копирует сессии, учётные данные, вложения, плагины и строки профиля в этот каталог. Старый только читается.',
  source: 'Откуда',
  target: 'Куда',
  nothing: 'В предыдущем каталоге нечего переносить.',
  alreadyImported: 'Уже перенесено {when}.',
  stepCopy: 'Копировать',
  stepSkip: 'Пропустить',
  absent: 'нет в предыдущем каталоге',
  exists: 'уже есть здесь',
  inUse: 'Похоже, предыдущий каталог используется. Закройте другой harness или всё равно скопируйте.',
  apply: 'Перенести сейчас',
  force: 'Всё равно скопировать',
  applying: 'Перенос…',
  applied: 'Перенесено: {categories}.',
  failed: 'Перенос не удался: {message}',
  unavailable: 'Предыдущий каталог недоступен для чтения.',
  retry: 'Повторить',
}

/** Portuguese counterpart of the home migration dictionary. */
export const pt: Record<keyof typeof en, string> = {
  panel: 'Migração do diretório',
  bannerOffer: 'Trazer {source}',
  bannerDismiss: 'Agora não',
  title: 'Trazer o diretório do harness anterior',
  intro: 'Copia sessões, credenciais, anexos, plugins e linhas de perfil para este diretório. O anterior é apenas lido.',
  source: 'De',
  target: 'Para',
  nothing: 'Não há nada para importar do diretório anterior.',
  alreadyImported: 'Já importado em {when}.',
  stepCopy: 'Copiar',
  stepSkip: 'Ignorar',
  absent: 'ausente no diretório anterior',
  exists: 'já presente aqui',
  inUse: 'O diretório anterior parece em uso. Feche o outro harness ou copie mesmo assim.',
  apply: 'Importar agora',
  force: 'Copiar mesmo assim',
  applying: 'Importando…',
  applied: 'Importado: {categories}.',
  failed: 'A importação falhou: {message}',
  unavailable: 'Não foi possível ler o diretório anterior.',
  retry: 'Tentar novamente',
}

/** Keys the panel renders; every language above supplies all of them. */
export type HomeImportKey = keyof typeof en

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Copy owned by the home migration panel. */
    'home-import': HomeImportKey
  }
}
