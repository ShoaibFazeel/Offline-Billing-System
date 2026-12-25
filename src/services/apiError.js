/** The backend's own message, without the text Electron puts in front of it */
export const getApiErrorMessage = (error) =>
  (error?.message || "Something went wrong").replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, "")
