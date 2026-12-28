import { Link } from "react-router-dom";

import appMark from "@/assets/images/app-mark.png";

interface AppMarkPropsType {
  // Coloured panels need the white tile; the darker half of the mark blends into purple.
  tile?: boolean;
}

export const AppMark = ({ tile = false }: AppMarkPropsType) => (
  <img src={appMark} alt="" className={`brand-mark ${tile ? "brand-mark-tile" : ""}`} />
);

const AppLogo = () => (
  <Link
    to="/dashboard"
    aria-label="Split Slate dashboard"
    className="inline-flex items-center gap-2"
  >
    <AppMark />
    <span className="brand-name">
      Split<span>Slate</span>
    </span>
  </Link>
);

export default AppLogo;
