/** Small things the screens remember on this computer, such as the last search */
const storageService = {
  getLocalItem: (key) => window.localStorage.getItem(key),
  setLocalItem: (key, value) => window.localStorage.setItem(key, value),
  removeLocalItem: (key) => window.localStorage.removeItem(key),
}

export default storageService
