import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import "./index.css"
import configService from "./services/ConfigService"

const root = createRoot(document.getElementById("root"))

// The date format has to be known before the first screen is drawn
configService.init().then(() => {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
