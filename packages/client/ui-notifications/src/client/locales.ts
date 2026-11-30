/** `settings.notifications` dictionaries for the General Settings row and its notifications. */

/** Simplified Chinese dictionary (the key-set source of truth). */
export const zh = {
  'notifications.desktop.title': '桌面通知',
  'notifications.desktop.description': '事件发生时显示系统通知',
  'notifications.desktop.allow': '允许通知',
  'notifications.desktop.denied': '浏览器已屏蔽此站点的通知，请在其站点设置中允许',
  'notifications.desktop.unsupported': '此浏览器不支持桌面通知',
  'notifications.sound.title': '提示音',
  'notifications.sound.description': '每次通知时播放一段短提示音',
  'notifications.backgroundOnly.title': '仅后台提醒',
  'notifications.backgroundOnly.description': '此窗口在前台时不提醒',
  'notifications.complete.title': '回复完成时',
  'notifications.complete.description': '一轮回复结束时提醒',
  'notifications.attention.title': '需要你操作时',
  'notifications.attention.description': '等待批准、回答问题或确认计划时提醒',
  'notifications.preview': '试听',
  'notifications.volume.title': '提示音音量',

  'notifications.volume.description': '调整提示音的响度',

  'notifications.volume.percent': '{value}%',  'notifications.saveFailed': '无法保存此设置',
  'notification.appName': 'Enoa Harness',
  'notification.complete': '回复已完成',
  'notification.failed': '回复出错结束',
  'notification.attention': '需要你的回答',
} satisfies Record<string, string>

/** The settings.notifications namespace key union. */
export type NotificationKey = keyof typeof zh

/** English dictionary, checked complete against the zh key set. */
export const en = {
  'notifications.desktop.title': 'Desktop notifications',
  'notifications.desktop.description': 'Show a system notification when something happens',
  'notifications.desktop.allow': 'Allow notifications',
  'notifications.desktop.denied': 'This browser blocks notifications for this site; allow them in site settings',
  'notifications.desktop.unsupported': 'This browser does not support desktop notifications',
  'notifications.sound.title': 'Sound',
  'notifications.sound.description': 'Play a short chime with each notification',
  'notifications.backgroundOnly.title': 'Only in the background',
  'notifications.backgroundOnly.description': 'Stay quiet while this window is in the foreground',
  'notifications.complete.title': 'When a reply finishes',
  'notifications.complete.description': 'Notify when a reply turn ends',
  'notifications.attention.title': 'When the agent needs you',
  'notifications.attention.description': 'Notify when an approval, a question, or a plan review is waiting',
  'notifications.preview': 'Preview',
  'notifications.volume.title': 'Chime volume',

  'notifications.volume.description': 'Adjust how loud the chime plays',

  'notifications.volume.percent': '{value}%',  'notifications.saveFailed': 'Could not save this preference',
  'notification.appName': 'Enoa Harness',
  'notification.complete': 'Reply ready',
  'notification.failed': 'The reply ended with an error',
  'notification.attention': 'Your agent needs your answer',
} satisfies Record<NotificationKey, string>

/** Japanese dictionary. */
export const ja = {
  'notifications.desktop.title': 'デスクトップ通知',
  'notifications.desktop.description': 'イベント発生時にシステム通知を表示します',
  'notifications.desktop.allow': '通知を許可',
  'notifications.desktop.denied': 'このサイトの通知はブラウザでブロックされています。サイト設定で許可してください',
  'notifications.desktop.unsupported': 'このブラウザはデスクトップ通知に対応していません',
  'notifications.sound.title': '通知音',
  'notifications.sound.description': '通知のたびに短い音を鳴らします',
  'notifications.backgroundOnly.title': 'バックグラウンド時のみ',
  'notifications.backgroundOnly.description': 'このウィンドウが前面にあるときは通知しません',
  'notifications.complete.title': '返信が完了したとき',
  'notifications.complete.description': '1ターンの返信が終わったときに通知します',
  'notifications.attention.title': '操作が必要なとき',
  'notifications.attention.description': '承認・質問への回答・計画の確認を待つときに通知します',
  'notifications.preview': '試聴',
  'notifications.volume.title': '通知音の音量',

  'notifications.volume.description': '通知音の大きさを調整します',

  'notifications.volume.percent': '{value}%',  'notifications.saveFailed': 'この設定を保存できませんでした',
  'notification.appName': 'Enoa Harness',
  'notification.complete': '返信が完了しました',
  'notification.failed': '返信がエラーで終了しました',
  'notification.attention': '回答が必要です',
} satisfies Record<NotificationKey, string>

/** Spanish dictionary. */
export const es = {
  'notifications.desktop.title': 'Notificaciones de escritorio',
  'notifications.desktop.description': 'Muestra una notificación del sistema cuando ocurre un evento',
  'notifications.desktop.allow': 'Permitir notificaciones',
  'notifications.desktop.denied': 'El navegador bloquea las notificaciones de este sitio; permítelas en los ajustes del sitio',
  'notifications.desktop.unsupported': 'Este navegador no admite notificaciones de escritorio',
  'notifications.sound.title': 'Sonido',
  'notifications.sound.description': 'Reproduce un tono breve con cada notificación',
  'notifications.backgroundOnly.title': 'Solo en segundo plano',
  'notifications.backgroundOnly.description': 'No avisar mientras esta ventana está en primer plano',
  'notifications.complete.title': 'Cuando termina una respuesta',
  'notifications.complete.description': 'Avisar al terminar el turno de respuesta',
  'notifications.attention.title': 'Cuando se necesita tu intervención',
  'notifications.attention.description': 'Avisar cuando se espera una aprobación, una respuesta o la revisión de un plan',
  'notifications.preview': 'Escuchar',
  'notifications.volume.title': 'Volumen del tono',

  'notifications.volume.description': 'Ajusta el volumen del tono',

  'notifications.volume.percent': '{value} %',  'notifications.saveFailed': 'No se pudo guardar esta preferencia',
  'notification.appName': 'Enoa Harness',
  'notification.complete': 'Respuesta lista',
  'notification.failed': 'La respuesta terminó con un error',
  'notification.attention': 'Tu agente necesita tu respuesta',
} satisfies Record<NotificationKey, string>

/** French dictionary. */
export const fr = {
  'notifications.desktop.title': 'Notifications de bureau',
  'notifications.desktop.description': 'Affiche une notification système lorsqu’un événement survient',
  'notifications.desktop.allow': 'Autoriser les notifications',
  'notifications.desktop.denied': 'Le navigateur bloque les notifications de ce site ; autorisez-les dans les paramètres du site',
  'notifications.desktop.unsupported': 'Ce navigateur ne prend pas en charge les notifications de bureau',
  'notifications.sound.title': 'Son',
  'notifications.sound.description': 'Joue un bref carillon à chaque notification',
  'notifications.backgroundOnly.title': 'Uniquement en arrière-plan',
  'notifications.backgroundOnly.description': 'Ne pas notifier lorsque cette fenêtre est au premier plan',
  'notifications.complete.title': 'Lorsqu’une réponse se termine',
  'notifications.complete.description': 'Notifier à la fin du tour de réponse',
  'notifications.attention.title': 'Lorsqu’une action est attendue',
  'notifications.attention.description': 'Notifier lorsqu’une approbation, une réponse ou une révision de plan est attendue',
  'notifications.preview': 'Écouter',
  'notifications.volume.title': 'Volume du carillon',

  'notifications.volume.description': 'Règle le volume du carillon',

  'notifications.volume.percent': '{value} %',  'notifications.saveFailed': 'Impossible d’enregistrer cette préférence',
  'notification.appName': 'Enoa Harness',
  'notification.complete': 'Réponse prête',
  'notification.failed': 'La réponse s’est terminée par une erreur',
  'notification.attention': 'Votre agent attend votre réponse',
} satisfies Record<NotificationKey, string>

/** German dictionary. */
export const de = {
  'notifications.desktop.title': 'Desktop-Benachrichtigungen',
  'notifications.desktop.description': 'Zeigt eine Systembenachrichtigung, wenn ein Ereignis eintritt',
  'notifications.desktop.allow': 'Benachrichtigungen erlauben',
  'notifications.desktop.denied': 'Der Browser blockiert Benachrichtigungen dieser Seite; erlaube sie in den Website-Einstellungen',
  'notifications.desktop.unsupported': 'Dieser Browser unterstützt keine Desktop-Benachrichtigungen',
  'notifications.sound.title': 'Ton',
  'notifications.sound.description': 'Spielt bei jeder Benachrichtigung einen kurzen Klang ab',
  'notifications.backgroundOnly.title': 'Nur im Hintergrund',
  'notifications.backgroundOnly.description': 'Nicht benachrichtigen, solange dieses Fenster im Vordergrund ist',
  'notifications.complete.title': 'Wenn eine Antwort endet',
  'notifications.complete.description': 'Benachrichtigen, wenn der Antwortzug endet',
  'notifications.attention.title': 'Wenn deine Eingabe nötig ist',
  'notifications.attention.description': 'Benachrichtigen, wenn eine Freigabe, eine Antwort oder eine Planprüfung aussteht',
  'notifications.preview': 'Anhören',
  'notifications.volume.title': 'Klanglautstärke',

  'notifications.volume.description': 'Stellt die Lautstärke des Klangs ein',

  'notifications.volume.percent': '{value} %',  'notifications.saveFailed': 'Diese Einstellung konnte nicht gespeichert werden',
  'notification.appName': 'Enoa Harness',
  'notification.complete': 'Antwort bereit',
  'notification.failed': 'Die Antwort endete mit einem Fehler',
  'notification.attention': 'Dein Agent wartet auf deine Antwort',
} satisfies Record<NotificationKey, string>

/** Russian dictionary. */
export const ru = {
  'notifications.desktop.title': 'Уведомления на рабочем столе',
  'notifications.desktop.description': 'Показывать системное уведомление при событии',
  'notifications.desktop.allow': 'Разрешить уведомления',
  'notifications.desktop.denied': 'Браузер блокирует уведомления этого сайта; разрешите их в настройках сайта',
  'notifications.desktop.unsupported': 'Этот браузер не поддерживает уведомления на рабочем столе',
  'notifications.sound.title': 'Звук',
  'notifications.sound.description': 'Короткий сигнал при каждом уведомлении',
  'notifications.backgroundOnly.title': 'Только в фоне',
  'notifications.backgroundOnly.description': 'Не уведомлять, пока это окно на переднем плане',
  'notifications.complete.title': 'Когда ответ завершён',
  'notifications.complete.description': 'Уведомлять по завершении хода ответа',
  'notifications.attention.title': 'Когда нужно ваше действие',
  'notifications.attention.description': 'Уведомлять, когда ожидается подтверждение, ответ или проверка плана',
  'notifications.preview': 'Прослушать',
  'notifications.volume.title': 'Громкость сигнала',

  'notifications.volume.description': 'Регулирует громкость сигнала',

  'notifications.volume.percent': '{value} %',  'notifications.saveFailed': 'Не удалось сохранить эту настройку',
  'notification.appName': 'Enoa Harness',
  'notification.complete': 'Ответ готов',
  'notification.failed': 'Ответ завершился ошибкой',
  'notification.attention': 'Агенту нужен ваш ответ',
} satisfies Record<NotificationKey, string>

/** Brazilian Portuguese dictionary. */
export const pt = {
  'notifications.desktop.title': 'Notificações da área de trabalho',
  'notifications.desktop.description': 'Mostra uma notificação do sistema quando um evento ocorre',
  'notifications.desktop.allow': 'Permitir notificações',
  'notifications.desktop.denied': 'O navegador bloqueia notificações deste site; permita nas configurações do site',
  'notifications.desktop.unsupported': 'Este navegador não oferece notificações da área de trabalho',
  'notifications.sound.title': 'Som',
  'notifications.sound.description': 'Toca um sinal curto a cada notificação',
  'notifications.backgroundOnly.title': 'Apenas em segundo plano',
  'notifications.backgroundOnly.description': 'Não notificar enquanto esta janela estiver em primeiro plano',
  'notifications.complete.title': 'Quando uma resposta termina',
  'notifications.complete.description': 'Notificar ao fim do turno de resposta',
  'notifications.attention.title': 'Quando precisa da sua ação',
  'notifications.attention.description': 'Notificar quando aguarda aprovação, resposta ou revisão de plano',
  'notifications.preview': 'Ouvir',
  'notifications.volume.title': 'Volume do sinal',

  'notifications.volume.description': 'Ajusta o volume do sinal',

  'notifications.volume.percent': '{value} %',  'notifications.saveFailed': 'Não foi possível salvar esta preferência',
  'notification.appName': 'Enoa Harness',
  'notification.complete': 'Resposta pronta',
  'notification.failed': 'A resposta terminou com erro',
  'notification.attention': 'O agente precisa da sua resposta',
} satisfies Record<NotificationKey, string>
