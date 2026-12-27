let showQuestion = null

/**
 * Asks the user in the app's own window and resolves to true or false.
 * question: { title, message, confirmLabel, cancelLabel, variant }, see ConfirmDialog
 */
export const askToConfirm = (question) =>
  new Promise((resolve) => (showQuestion ? showQuestion({ ...question, answer: resolve }) : resolve(false)))

/** ConfirmHost, which shows the questions, registers itself here */
export const setQuestionHandler = (handler) => {
  showQuestion = handler
}
