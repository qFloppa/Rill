import { useState } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  Clock3,
  Menu,
  Moon,
  Sun,
  Wallet,
  X,
  LayoutGrid,
  Users,
  Link,
  ContactRound,
} from "lucide-react";
import { useRill } from "../context/RillContext";
import { useTheme } from "../hooks/useTheme";
import { chain } from "../lib/config";
import { shortAddress } from "../lib/domain";
import { Dialog, ReceiptLink } from "./Primitives";
import { WalletDialogs } from "./WalletDialogs";
import { RillMark } from "./RillMark";

export function Shell({
  route,
  children,
}: {
  route: string;
  children: ReactNode;
}) {
  const {
    wallet,
    setWalletOpen,
    setFaucetOpen,
    feedback,
    setFeedback,
    pending,
    storageError,
  } = useRill();
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const { theme, toggle: toggleTheme } = useTheme();
  const activity = route === "/activity";
  const links = [
    {
      href: "/",
      label: "Overview",
      icon: LayoutGrid,
      selected: route === "/",
    },
    {
      href: "/streams",
      label: "Streams",
      icon: ArrowRightLeft,
      selected: route.startsWith("/streams") || route === "/create",
    },
    {
      href: "/batch",
      label: "Team payouts",
      icon: Users,
      selected: route === "/batch",
    },
    {
      href: "/request",
      label: "Request a payment",
      icon: Link,
      selected: route === "/request",
    },
    {
      href: "/contacts",
      label: "Contacts",
      icon: ContactRound,
      selected: route === "/contacts",
    },
    { href: "/activity", label: "Activity", icon: Clock3, selected: activity },
  ];
  const renderNavigation = (mobile: boolean) => (
    <nav aria-label="Main navigation">
      {links.map(({ href, label, icon: Icon, selected }, index) => (
        <a
          key={href}
          href={`#${href}`}
          className={selected ? "selected" : ""}
          aria-current={selected ? "page" : undefined}
          onClick={() => setMenu(false)}
          style={
            mobile
              ? { transitionDelay: `${index * 20}ms` }
              : undefined
          }
        >
          {!mobile && selected ? (
            <motion.span
              layoutId="sidebar-active-pill"
              className="nav-active-pill"
              transition={{ type: "spring", duration: 0.34, bounce: 0.12 }}
              aria-hidden="true"
            />
          ) : null}
          <Icon size={17} />
          <span className="nav-label">{label}</span>
        </a>
      ))}
    </nav>
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="wordmark" href="#/" aria-label="rillX">
          <span className="brand-symbol-wrap">
            <RillMark className="brand-symbol" />
          </span>
          <span className="wordmark-text" aria-hidden="true">
            rill<span className="wordmark-x">X</span>
          </span>
        </a>
        <span className="brand-caption">Contributor payments</span>
        {renderNavigation(false)}
        <div className="rail-bottom">
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
          >
            <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          <button className="text-button" onClick={() => setHelp(true)}>
            How streams work
            <ArrowUpRight size={14} />
          </button>
          <span className="network">
            <i />
            {chain.name}
          </span>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-header">
          <a className="wordmark mobile-logo" href="#/" aria-label="rillX">
            <span className="brand-symbol-wrap">
              <RillMark className="brand-symbol" />
            </span>
            <span className="wordmark-text" aria-hidden="true">
              rill<span className="wordmark-x">X</span>
            </span>
          </a>
          <a
            className="breadcrumb"
            href={
              route === "/setup"
                ? "#/setup"
                : `#${links.find((link) => link.selected)?.href ?? "/"}`
            }
          >
            {route === "/setup"
              ? "Setup"
              : (links.find((link) => link.selected)?.label ?? "Overview")}
          </a>
          <div className="header-actions">
            <button
              type="button"
              className="icon-button theme-toggle-mobile"
              onClick={toggleTheme}
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="secondary wallet-button"
              onClick={() => setWalletOpen(true)}
            >
              {wallet.account ? (
                <>
                  <i className="status-dot" />
                  {shortAddress(wallet.account)}
                </>
              ) : (
                <>
                  <Wallet size={16} />
                  Connect wallet
                </>
              )}
            </button>
            <button
              className="icon-button menu-toggle"
              aria-label={menu ? "Close navigation" : "Open navigation"}
              aria-expanded={menu}
              aria-controls="mobile-navigation"
              onClick={() => setMenu((value) => !value)}
            >
              {menu ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </header>
        <AnimatePresence initial={false}>
          {menu ? (
            <motion.div
              key="mobile-nav"
              className="mobile-nav"
              id="mobile-navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{
                opacity: 1,
                height: "auto",
                transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] },
              }}
              exit={{
                opacity: 0,
                height: 0,
                transition: { duration: 0.16, ease: [0.32, 0.72, 0, 1] },
              }}
            >
              <div className="mobile-nav-inner">{renderNavigation(true)}</div>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <main id="main-content" tabIndex={-1}>
          {route.startsWith("/streams/") ? (
            <a className="mobile-back" href="#/streams">
              <ArrowLeft size={15} />
              Streams
            </a>
          ) : null}
          {wallet.account && wallet.network !== chain.id ? (
            <div className="notice">
              Switch your wallet to {chain.name} to continue.
              <button onClick={() => void wallet.switchNetwork()}>
                Switch network
              </button>
              {wallet.error ? <span role="alert">{wallet.error}</span> : null}
            </div>
          ) : null}
          {storageError ? (
            <p className="notice error" role="alert">
              {storageError}
            </p>
          ) : null}
          <div className="route-content" key={route}>{children}</div>
        </main>
        <div className="toast-stack" aria-live="polite">
          <AnimatePresence>
            {feedback ? (
              <motion.div
                key={`feedback-${feedback.hash ?? feedback.message}`}
                className={`toast-card transaction-notice ${feedback.state === "failed" ? "error" : feedback.state}`}
                role={feedback.state === "failed" ? "alert" : "status"}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.45}
                onDragEnd={(_, info) => {
                  if (Math.abs(info.offset.x) > 80 || Math.abs(info.velocity.x) > 220) {
                    setFeedback(undefined);
                  }
                }}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] },
                }}
                exit={{
                  opacity: 0,
                  y: 8,
                  scale: 0.96,
                  transition: { duration: 0.14, ease: "easeOut" },
                }}
              >
                <span className="toast-icon" aria-hidden="true">
                  {feedback.state === "failed" ? (
                    <AlertCircle size={15} />
                  ) : feedback.state === "confirmed" ? (
                    <Check size={15} />
                  ) : (
                    <span className="toast-spinner" />
                  )}
                </span>
                <div className="toast-body">
                  <span>{feedback.message}</span>
                  {feedback.hash ? <ReceiptLink hash={feedback.hash} /> : null}
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Dismiss notification"
                  onClick={() => setFeedback(undefined)}
                >
                  <X size={15} />
                </button>
              </motion.div>
            ) : null}
            {pending
              .filter(
                (tx) => tx.chainId === chain.id && tx.hash !== feedback?.hash,
              )
              .map((tx) => (
                <motion.div
                  className="toast-card"
                  role="status"
                  key={tx.hash}
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] },
                  }}
                  exit={{
                    opacity: 0,
                    y: 8,
                    scale: 0.96,
                    transition: { duration: 0.14, ease: "easeOut" },
                  }}
                >
                  <span className="toast-icon" aria-hidden="true">
                    <span className="toast-spinner" />
                  </span>
                  <div className="toast-body">
                    <span>
                      {tx.action === "deploy" ? "Deployment" : "Transaction"}{" "}
                      pending. Waiting for a block confirmation.
                    </span>
                    <ReceiptLink hash={tx.hash} />
                  </div>
                </motion.div>
              ))}
          </AnimatePresence>
        </div>
        <footer>
          <span>
            {route === "/"
              ? "Test tokens have no monetary value. Network fees apply."
              : `${chain.name} · Test tokens have no monetary value.`}
          </span>
          {route === "/" ? (
            <button className="text-button" onClick={() => setFaucetOpen(true)}>
              Get test QMS
              <ArrowUpRight size={12} />
            </button>
          ) : null}
        </footer>
      </div>
      <WalletDialogs />
      <AnimatePresence>
        {help ? (
          <Dialog
            key="help-dialog"
            title="A payment. A little at a time."
            onClose={() => setHelp(false)}
          >
            <p>
              Fund a payment once. QMS stays in the stream contract and unlocks
              for the recipient as time passes.
            </p>
            <p>
              The recipient can withdraw available QMS whenever they’re ready. The
              sender can cancel before the stream ends: unlocked QMS stays with
              the recipient, and the rest returns to the sender.
            </p>
            <p className="muted">
              The one-minute trial sends 1 test QMS to your own wallet over 60
              seconds. Network fees are paid separately.
            </p>
            <a
              className="primary full"
              href="#/create?trial=1"
              onClick={() => setHelp(false)}
            >
              Try a 1-minute stream
            </a>
          </Dialog>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
