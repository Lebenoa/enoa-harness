/** Copy for the bot list, the panel, and the sidebar rows. */
export const en = {
  panel: 'Bots',
  title: 'Bot teammates',
  intro: 'A bot keeps its own home: standing instructions in BOT.md, notes in MEMORY.md. Create one here; it outlives the chat it was made in.',
  nameLabel: 'Bot name',
  namePlaceholder: 'release-captain',
  rolePlaceholder: 'What it owns (optional)',
  create: 'Create bot',
  creating: 'Creating…',
  empty: 'No bots yet.',
  loading: 'Loading bots…',
  registryError: 'Could not read the bot registry: {message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: 'Add a durable note…',
  remember: 'Remember',
  unavailable: 'The Host does not serve the bot registry in this profile.',
  sectionLabel: 'Bots',
} as const

/** Chinese counterpart of the bots dictionary. */
export const zh: Record<keyof typeof en, string> = {
  panel: '机器人',
  title: '机器人队友',
  intro: '每个机器人都有自己的主目录：常驻指令写在 BOT.md，笔记写在 MEMORY.md。在这里创建，它会比创建它的对话活得更久。',
  nameLabel: '机器人名称',
  namePlaceholder: 'release-captain',
  rolePlaceholder: '它负责什么（可选）',
  create: '创建机器人',
  creating: '正在创建…',
  empty: '还没有机器人。',
  loading: '正在加载机器人…',
  registryError: '无法读取机器人注册表：{message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: '添加一条长期笔记…',
  remember: '记住',
  unavailable: '当前配置没有提供机器人注册表。',
  sectionLabel: '机器人',
}

/** Japanese counterpart of the bots dictionary. */
export const ja: Record<keyof typeof en, string> = {
  panel: 'ボット',
  title: 'ボットのチームメイト',
  intro: 'ボットは自分のホームを持ちます。常駐の指示は BOT.md、メモは MEMORY.md。ここで作成すると、作成した会話より長く残ります。',
  nameLabel: 'ボット名',
  namePlaceholder: 'release-captain',
  rolePlaceholder: '担当（任意）',
  create: 'ボットを作成',
  creating: '作成中…',
  empty: 'ボットはまだありません。',
  loading: 'ボットを読み込み中…',
  registryError: 'ボット登録を読み取れません：{message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: '長く残すメモを追加…',
  remember: '記録',
  unavailable: 'この構成ではボット登録が提供されていません。',
  sectionLabel: 'ボット',
}

/** Spanish counterpart of the bots dictionary. */
export const es: Record<keyof typeof en, string> = {
  panel: 'Bots',
  title: 'Compañeros bot',
  intro: 'Cada bot tiene su propio directorio: instrucciones en BOT.md y notas en MEMORY.md. Créalo aquí; vive más que el chat donde nació.',
  nameLabel: 'Nombre del bot',
  namePlaceholder: 'release-captain',
  rolePlaceholder: 'De qué se encarga (opcional)',
  create: 'Crear bot',
  creating: 'Creando…',
  empty: 'Aún no hay bots.',
  loading: 'Cargando bots…',
  registryError: 'No se pudo leer el registro de bots: {message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: 'Añadir una nota duradera…',
  remember: 'Recordar',
  unavailable: 'Esta composición no sirve el registro de bots.',
  sectionLabel: 'Bots',
}

/** French counterpart of the bots dictionary. */
export const fr: Record<keyof typeof en, string> = {
  panel: 'Bots',
  title: 'Équipiers bots',
  intro: 'Chaque bot a son dossier : consignes dans BOT.md, notes dans MEMORY.md. Créez-le ici ; il survit à la conversation qui l’a créé.',
  nameLabel: 'Nom du bot',
  namePlaceholder: 'release-captain',
  rolePlaceholder: 'Ce dont il s’occupe (facultatif)',
  create: 'Créer le bot',
  creating: 'Création…',
  empty: 'Aucun bot pour l’instant.',
  loading: 'Chargement des bots…',
  registryError: 'Registre des bots illisible : {message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: 'Ajouter une note durable…',
  remember: 'Mémoriser',
  unavailable: 'Cette composition ne fournit pas le registre des bots.',
  sectionLabel: 'Bots',
}

/** German counterpart of the bots dictionary. */
export const de: Record<keyof typeof en, string> = {
  panel: 'Bots',
  title: 'Bot-Teamkollegen',
  intro: 'Jeder Bot hat ein eigenes Verzeichnis: Anweisungen in BOT.md, Notizen in MEMORY.md. Hier anlegen; er überlebt den Chat, in dem er entstand.',
  nameLabel: 'Bot-Name',
  namePlaceholder: 'release-captain',
  rolePlaceholder: 'Wofür er zuständig ist (optional)',
  create: 'Bot anlegen',
  creating: 'Wird angelegt…',
  empty: 'Noch keine Bots.',
  loading: 'Bots werden geladen…',
  registryError: 'Bot-Register nicht lesbar: {message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: 'Dauerhafte Notiz hinzufügen…',
  remember: 'Merken',
  unavailable: 'Diese Zusammensetzung stellt kein Bot-Register bereit.',
  sectionLabel: 'Bots',
}

/** Russian counterpart of the bots dictionary. */
export const ru: Record<keyof typeof en, string> = {
  panel: 'Боты',
  title: 'Боты-напарники',
  intro: 'У каждого бота свой каталог: указания в BOT.md, заметки в MEMORY.md. Создайте здесь — он переживёт чат, в котором появился.',
  nameLabel: 'Имя бота',
  namePlaceholder: 'release-captain',
  rolePlaceholder: 'За что отвечает (необязательно)',
  create: 'Создать бота',
  creating: 'Создание…',
  empty: 'Ботов пока нет.',
  loading: 'Загрузка ботов…',
  registryError: 'Не удалось прочитать реестр ботов: {message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: 'Добавить заметку надолго…',
  remember: 'Запомнить',
  unavailable: 'В этой конфигурации реестр ботов не предоставляется.',
  sectionLabel: 'Боты',
}

/** Portuguese counterpart of the bots dictionary. */
export const pt: Record<keyof typeof en, string> = {
  panel: 'Bots',
  title: 'Colegas bot',
  intro: 'Cada bot tem o próprio diretório: instruções em BOT.md, notas em MEMORY.md. Crie aqui; ele sobrevive à conversa em que nasceu.',
  nameLabel: 'Nome do bot',
  namePlaceholder: 'release-captain',
  rolePlaceholder: 'Do que cuida (opcional)',
  create: 'Criar bot',
  creating: 'Criando…',
  empty: 'Ainda não há bots.',
  loading: 'Carregando bots…',
  registryError: 'Não foi possível ler o registro de bots: {message}',
  identity: 'BOT.md',
  memory: 'MEMORY.md',
  notePlaceholder: 'Adicionar uma nota duradoura…',
  remember: 'Lembrar',
  unavailable: 'Esta composição não serve o registro de bots.',
  sectionLabel: 'Bots',
}

/** Keys the bot surfaces render. */
export type BotsKey = keyof typeof en

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Copy owned by the bots panel and its sidebar rows. */
    bots: BotsKey
  }
}
