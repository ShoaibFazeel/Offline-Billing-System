/** The backend's own message, without the text Electron puts in front of it */
export const getApiErrorMessage = (error) =>
  (error?.message || "Something went wrong").replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, "")

/** The backend's own explanation, except for a programming or database error, which means nothing to the user */
export const getSaveErrorMessage = (error, fallback) =>
  /SqliteError|TypeError/.test(error?.message || "") ? fallback : getApiErrorMessage(error)
