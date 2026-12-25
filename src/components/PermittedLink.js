import { Link } from "react-router-dom"
import { useSession } from "../hooks/useSession"

/** A link that is only shown to users who may open the page behind it */
export default function PermittedLink({ permission, level = "read", ...linkProps }) {
  const { can } = useSession()
  return can(permission, level) ? <Link {...linkProps} /> : null
}
