import { NavLink } from 'react-router-dom';

const linkBaseClasses =
  'px-3 py-2 rounded-md text-sm font-medium transition-colors';
const activeClasses = 'bg-brand-600 text-white';
const inactiveClasses = 'text-slate-600 hover:bg-slate-100';

export default function Navbar() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
        <span className="text-lg font-semibold text-slate-800">
          🎙️ Real-Time Transcriber
        </span>
        <nav className="flex gap-2">
          <NavLink
            to="/"
            className={({ isActive }) =>
              `${linkBaseClasses} ${isActive ? activeClasses : inactiveClasses}`
            }
          >
            Record
          </NavLink>
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `${linkBaseClasses} ${isActive ? activeClasses : inactiveClasses}`
            }
          >
            History
          </NavLink>
        </nav>
      </div>
    </header>
  );
}