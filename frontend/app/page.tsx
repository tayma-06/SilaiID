"use client";
import { useEffect, useId, useRef, useState } from "react";
const API_BASE = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "https://silaiid-api.onrender.com" : "")).replace(/\/$/, "");
import VisionAnalysis from "./components/VisionAnalysis";
import FitAvatar from "./components/FitAvatar";
import {
  ConstructionEditor,
  SpecificationPreview,
} from "./components/DesignSpecification";
import {
  changeMeasurementUnit,
  measurementWarnings,
  MeasurementGuide,
} from "./components/measurementUnits";
import TailoringRequests, {
  PhoneVerification,
} from "./components/TailoringRequests";
import SubscriptionPreferences from "./components/SubscriptionPreferences";
import BeautyStudio from "./components/BeautyStudio";
import PersonalColorStudio from "./components/PersonalColorStudio";
import VirtualTryOn from "./components/VirtualTryOn";
import CompleteMyLook, { LookHandoff } from "./components/CompleteMyLook";
import AvatarStudio from "./components/AvatarStudio";
import PhotoMeasurementEstimates from "./components/PhotoMeasurementEstimates";
import Mascot from "./components/Mascots";
import PhotoMeasurements from "./components/PhotoMeasurements";
import { editValue, mergeReading, type Mode, type Reading, type Unit } from "./lib/photoMeasurements";
import {
  Camera,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Scissors,
  LayoutGrid,
  Shirt,
  Ruler,
  Bookmark,
  History,
  ArrowLeft,
  Upload,
  Check,
  Download,
  LogOut,
  Leaf,
  X,
  Menu,
  ImageIcon,
  Send,
  Sparkles,
  Palette,
  Box,
} from "lucide-react";

type Item = Record<string, any>;
const blank: Item = {
  name: "Untitled design",
  garment: "Kameez",
  neckline: "Round",
  sleeves: "Three-quarter",
  sleeve_style: "Unknown",
  decoration: [],
  silhouette: "A-line",
  color: "#d9533f",
  fabric: "Cotton",
  pattern: "Embroidery",
  notes: "",
  inspiration_id: null,
  analysis_review_id: null,
  construction: {},
  finished_dimensions: {},
};
function designFingerprint(d: Item) {
  return JSON.stringify(
    Object.fromEntries(Object.keys(blank).map((k) => [k, d[k] ?? blank[k]])),
  );
}
const emptyProfile: Item = {
  name: "My SilaiID",
  unit: "cm",
  fit: "Comfortable",
  bust: "",
  waist: "",
  hip: "",
  shoulder: "",
  sleeve: "",
  length: "",
  approved: false,
};
const measures = ["bust", "waist", "hip", "shoulder", "sleeve", "length"];
const palettes = [
  "#d9533f",
  "#83cef6",
  "#ba9eff",
  "#e2fc91",
  "#ffcf4a",
  "#8d9fb7",
  "#40584d",
  "#9b4943",
];
function Garment({
  design = blank,
  small = false,
}: {
  design?: Item;
  small?: boolean;
}) {
  const patternId = useId().replace(/:/g, "");
  const sleeve =
    design.sleeves === "Full" ? 270 : design.sleeves === "Short" ? 153 : 220;
  const flare =
    design.silhouette === "Straight"
      ? 214
      : design.silhouette === "Flared"
        ? 250
        : 235;
  return (
    <svg
      viewBox="0 0 360 460"
      className={"garment " + (small ? "small" : "")}
      role="img"
      aria-label={`${design.color} ${design.silhouette} ${design.garment} with ${design.neckline} neckline`}
    >
      <defs>
        <pattern
          id={patternId}
          width="38"
          height="44"
          patternUnits="userSpaceOnUse"
        >
          <path
            d={
              design.pattern === "Striped"
                ? "M0 0V44M19 0V44M38 0V44"
                : design.pattern === "Geometric"
                  ? "M19 5 32 22 19 39 6 22Z"
                  : "M19 12v21m-8-12q8-15 8 0 0-15 8 0-8 8-8 0m8 5q-12-8-10 0 6 7 10 0 12-8 10 0-6 7-10 0"
            }
            fill="none"
            stroke="#fff"
            strokeWidth=".8"
            opacity=".65"
          />
        </pattern>
        <filter id="shadow">
          <feDropShadow dx="0" dy="10" stdDeviation="8" floodOpacity=".08" />
        </filter>
      </defs>
      <path
        d={`M137 65 ${design.sleeves === "Sleeveless" ? "122 77 129 133" : `105 77 64 ${sleeve} 101 ${sleeve + 12} 124 133`} 126 215 ${360 - flare} 398 Q180 413 ${flare} 398 L234 215 ${design.sleeves === "Sleeveless" ? "231 133 238 77" : `236 133 259 ${sleeve + 12} 296 ${sleeve} 255 77`} 223 65Z`}
        fill={design.color}
        stroke="#211b1d"
        strokeWidth="1.2"
        filter="url(#shadow)"
      />
      <path
        d={`M137 65 ${design.sleeves === "Sleeveless" ? "122 77 129 133" : `105 77 64 ${sleeve} 101 ${sleeve + 12} 124 133`} 126 215 ${360 - flare} 398 Q180 413 ${flare} 398 L234 215 ${design.sleeves === "Sleeveless" ? "231 133 238 77" : `236 133 259 ${sleeve + 12} 296 ${sleeve} 255 77`} 223 65Z`}
        fill={design.pattern === "Plain" ? "none" : `url(#${patternId})`}
      />
      <path
        d={
          design.neckline === "V-neck"
            ? "M153 65 180 117 207 65"
            : design.neckline === "Square"
              ? "M153 65V105H207V65"
              : design.neckline === "Boat"
                ? "M143 67Q180 95 217 67"
                : design.neckline === "Collar"
                  ? "M153 65 166 92 180 79 194 92 207 65"
                  : "M153 65Q153 115 180 115Q207 115 207 65"
        }
        fill="#fff5ee"
        stroke="#211b1d"
        strokeWidth="1.3"
      />
      <path
        d="M180 116v66M125 215l-8 140m118-140 8 140M130 390q50 10 100 0"
        stroke="#211b1d"
        fill="none"
        opacity=".4"
      />
      <g fill="#fff5ee">
        <circle cx="180" cy="131" r="2" />
        <circle cx="180" cy="145" r="2" />
        <circle cx="180" cy="159" r="2" />
      </g>
      <path d="M136 65q44-17 88 0" fill="none" stroke="#211b1d" />
      <path
        d="M163 62V48q0-17 17-17 17 0 17 13m-17 4v7m0 0-72 22m72-22 72 22"
        fill="none"
        stroke="#bca681"
        strokeWidth="2"
      />
    </svg>
  );
}

function GarmentDimensions({ design }: { design: Item }) {
  const dimensions = design.finished_dimensions;
  const included = measures.filter((k) => dimensions?.[k] != null);
  if (!included.length) return null;
  return (
    <div className="fit-summary">
      <strong>Finished garment · cm</strong>
      <div className="measure-summary">
        {included.map((key) => (
          <span key={key}>
            {key}<b>{dimensions[key]}</b>
            {dimensions.photo_estimates?.includes(key) && <small>Photo estimate</small>}
          </span>
        ))}
      </div>
      <small>Verify these dimensions on the garment before cutting.</small>
    </div>
  );
}

export default function App() {
  const [lookHandoff, setLookHandoff] = useState<LookHandoff | undefined>(),
    [beautySource, setBeautySource] = useState<string | undefined>(),
    [tryonSource, setTryonSource] = useState<string | undefined>();
  function completeLook(value: LookHandoff) {
    setLookHandoff({ ...value, sequence: Date.now() });
    nav("look");
  }
  const [feedbackDesign, setFeedbackDesign] = useState("");
  const [view, setView] = useState("home"),
    [token, setToken] = useState(""),
    [name, setName] = useState(""),
    [designs, setDesigns] = useState<Item[]>([]),
    [profiles, setProfiles] = useState<Item[]>([]),
    [feedback, setFeedback] = useState<Item[]>([]),
    [notifications, setNotifications] = useState<Item[]>([]);
  const [design, setDesign] = useState<Item>({ ...blank }),
    [active, setActive] = useState<string | null>(null),
    [step, setStep] = useState(0),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [authOpen, setAuthOpen] = useState(false),
    [register, setRegister] = useState(true),
    [mobile, setMobile] = useState(false),
    [preview, setPreview] = useState(""),
    [profileId, setProfileId] = useState(""),
    [filter, setFilter] = useState("All designs");
  const [measurement, setMeasurement] = useState<Item>(emptyProfile);
  const [measureMode, setMeasureMode] = useState<Mode>("body");
  const [measureOrigin, setMeasureOrigin] = useState("home");
  const [phone, setPhone] = useState(""),
    [consent, setConsent] = useState(false),
    [fit, setFit] = useState("Just right"),
    [fitNotes, setFitNotes] = useState("");
  const [colorProfile, setColorProfile] = useState<Item | null>(null);
  const [localHost, setLocalHost] = useState(false),
    [tryonResearch, setTryonResearch] = useState(false);

  const input = useRef<HTMLInputElement>(null);
  const [hydrated, setHydrated] = useState(false),
    [savedFingerprint, setSavedFingerprint] = useState(
      designFingerprint(blank),
    );
  const dirty = designFingerprint(design) !== savedFingerprint;
  useEffect(() => {
    const key = sessionStorage.getItem("silai-token") || "";
    setToken(key);
    setName(sessionStorage.getItem("silai-name") || "");
    try {
      const stored = JSON.parse(
        sessionStorage.getItem("silai-draft:" + key) || "null",
      );
      if (key && stored?.design) {
        setDesign({ ...blank, ...stored.design });
        setActive(stored.active || null);
        setStep(stored.step || 0);
        setProfileId(stored.profileId || "");
        setSavedFingerprint(
          stored.savedFingerprint || designFingerprint(blank),
        );
        setView(stored.view || "home");
      }
    } catch {
      sessionStorage.removeItem("silai-draft:" + key);
    }
    const local = ["127.0.0.1", "localhost"].includes(location.hostname);
    setLocalHost(local);
    setTryonResearch(
      local && sessionStorage.getItem("silai-tryon-research") === "1",
    );
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (token && hydrated)
      sessionStorage.setItem(
        "silai-draft:" + token,
        JSON.stringify({
          design,
          active,
          step,
          profileId,
          savedFingerprint,
          view,
        }),
      );
  }, [
    token,
    hydrated,
    design,
    active,
    step,
    profileId,
    savedFingerprint,
    view,
  ]);
  useEffect(() => {
    let url = "";
    let disposed = false;
    setPreview("");
    if (token && design.inspiration_id)
      api(
        `/inspirations/${design.inspiration_id}/image`,
        "GET",
        undefined,
        true,
      )
        .then((blob) => {
          if (!disposed) {
            url = URL.createObjectURL(blob);
            setPreview(url);
          }
        })
        .catch(tell);
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [token, design.inspiration_id]);

  async function api(path: string, method = "GET", data?: any, raw = false) {
    const res = await fetch(API_BASE + "/api/v1" + path, {
      method,
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(data instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: data
        ? data instanceof FormData
          ? data
          : JSON.stringify(data)
        : undefined,
    });
    if (!res.ok) {
      const err = await res
        .json()
        .catch(() => ({ detail: "Connection failed" }));
      if (res.status === 401) {
        setAuthOpen(true);
      }
      throw Error(
        typeof err.detail === "string"
          ? err.detail
          : "Please check all required fields.",
      );
    }
    return raw ? res.blob() : res.json();
  }
  async function refresh() {
    try {
      const [d, p, f, n] = await Promise.all([
        api("/designs"),
        api("/profiles"),
        api("/feedback"),
        api("/notifications"),
      ]);
      setDesigns(d.reverse());
      setProfiles(p.reverse());
      setFeedback(f.reverse());
      setNotifications(n.reverse());
      if (p.length) setProfileId(p[0].id);
    } catch (e) {
      tell(e);
    }
  }
  useEffect(() => {
    if (token) refresh();
  }, [token]);
  useEffect(() => {
    if (token)
      api("/color/profile")
        .then((item: Item | null) => setColorProfile(item))
        .catch(() => undefined);
    else setColorProfile(null);
  }, [token]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  function tell(e: any) {
    setNotice(e instanceof Error ? e.message : String(e));
  }
  async function work(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      tell(e);
    } finally {
      setBusy(false);
    }
  }
  function applyMeasurements(mode: Mode, reading: Reading, unit: Unit) {
    const body = mode === "body";
    const previous = body ? measurement : design.finished_dimensions || {};
    const replacing = Object.keys(reading.values).filter(
      (key) => previous[key] !== "" && previous[key] != null,
    );
    if (replacing.length && !window.confirm(
      "Replace these values in the current draft? " + replacing.join(", "),
    )) return;
    if (body) {
      const current = changeMeasurementUnit(measurement, unit);
      setMeasurement({ ...mergeReading(current, reading, unit), approved: false });
      nav("profile");
      tell("Review the measurements and fill any gaps before saving your SilaiID.");
    } else {
      setDesign({ ...design, finished_dimensions: mergeReading(previous, reading, "cm") });
      setStep(1);
      nav("studio");
      tell("Finished dimensions added in centimeters. Check them before saving the draft.");
    }
  }
  function nav(v: string) {
    setMobile(false);
    if (v === "measure" || v === "copy-garment") {
      if (view === "measure") return;
      setMeasureOrigin(view);
      setMeasureMode(v === "copy-garment" ? "garment" : "body");
      v = "measure";
    }
    setView(v);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function create() {
    if (
      dirty &&
      !window.confirm("Start a new design and discard the unsaved changes?")
    )
      return;
    setSavedFingerprint(designFingerprint(blank));
    setDesign({ ...blank });
    setActive(null);
    setPreview("");
    setStep(0);
    nav("studio");
  }
  async function open(d: Item) {
    if (
      dirty &&
      !window.confirm("Open this design and discard the unsaved changes?")
    )
      return;
    setDesign({ ...blank, ...d });
    setSavedFingerprint(designFingerprint({ ...blank, ...d }));
    setActive(d.id);
    setStep(1);
    nav("studio");
  }
  function applyPaletteColor(color: Item) {
    if (!colorProfile) return;
    if (
      design.color !== color.hex &&
      !window.confirm(
        `Replace the current garment color with ${color.name || color.hex}?`,
      )
    )
      return;
    setDesign({ ...design, color: color.hex });
    tell(`${color.name || color.hex} added to your design.`);
  }

  async function save() {
    if (!token) {
      setAuthOpen(true);
      throw Error("Create an account to save your design.");
    }
    const body = Object.fromEntries(
      Object.keys(blank).map((k) => [k, design[k]]),
    );
    const saved = await api(
      active ? "/designs/" + active : "/designs",
      active ? "PATCH" : "POST",
      body,
    );
    setActive(saved.id);
    setDesign(saved);
    setSavedFingerprint(designFingerprint(saved));
    await refresh();
    return saved;
  }
  async function download(version?: number) {
    if (!active) return;
    const b = await api(
      `/designs/${active}/brief.pdf${version ? "?version=" + version : ""}`,
      "GET",
      undefined,
      true,
    );
    const u = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = u;
    a.download = `silaiD-${active.slice(0, 8)}${version ? "-v" + version : ""}.pdf`;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
  }
  const selectedProfile = profiles.find((p) => p.id === profileId),
    ready = designs.filter((d) => d.versions?.length).length;
  const navs = [
    ["home", "My workspace", LayoutGrid],
    ["measure", "Photo measurements", Camera],
    ["studio", "Design Studio", Scissors],
    ["avatar", "3D Fitting Room", Box],
    ["beauty", "Beauty Studio", Sparkles],
    ["color", "Personal Color", Palette],
    ["look", "Complete My Look", Sparkles],
    ["tryon", "Photo Try-On", Shirt],
    ["designs", "My designs", Bookmark],
    ["profile", "My SilaiID", Ruler],
    ["history", "Fit history", History],
  ] as const;
  return (
    <div className="app">
      <aside className={mobile ? "sidebar show" : "sidebar"}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            nav("home");
          }}
        >
          silai<span>D</span>
          <Scissors size={24} />
        </a>
        <div className="brand-note">MAKE · PLAY · FIT</div>
        <div className="nav-caption">YOUR ATELIER</div>
        <nav>
          {navs.map(([v, label, Icon]) => (
            <button
              key={v}
              className={view === v ? "nav active" : "nav"}
              onClick={() => nav(v)}
            >
              <Icon size={19} />
              <span>{label}</span>
              {v === "designs" && designs.length > 0 && (
                <span className="count">{designs.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-create">
          <Mascot variant="bird" />
          <h3>
            Small idea.
            <br />
            Big main-character energy.
          </h3>
          <p>Make something that feels uniquely yours.</p>
          <button onClick={create}>
            Create a design <Plus size={16} />
          </button>
        </div>
        <div className="sidebar-bottom">
          <div className="avatar">{name ? name[0].toUpperCase() : "S"}</div>
          <div>
            <strong>{name || "Your personal studio"}</strong>
            <small>{token ? "Private workspace" : "Let’s make it yours"}</small>
          </div>
          <button
            aria-label={token ? "Sign out" : "Sign in"}
            onClick={() => {
              if (token) {
                work(async () => {
                  await api("/session/logout", "POST");
                  sessionStorage.removeItem("silai-draft:" + token);
                  setDesign({ ...blank });
                  setSavedFingerprint(designFingerprint(blank));
                  setActive(null);
                  setStep(0);
                  setPreview("");
                  sessionStorage.removeItem("silai-token");
                  sessionStorage.removeItem("silai-name");
                  setToken("");
                  setName("");
                  setDesigns([]);
                  setProfiles([]);
                  setMeasurement(emptyProfile);
                  setProfileId("");
                  setFeedback([]);
                  setNotifications([]);
                  setLookHandoff(undefined);
                  setBeautySource(undefined);
                  setTryonSource(undefined);
                  nav("home");
                });
              } else setAuthOpen(true);
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {mobile && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main">
        <header>
          <button
            className="mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMobile(!mobile)}
          >
            <Menu />
          </button>
          <span className="breadcrumb">
            Your atelier <span>/</span>{" "}
            <b>
              {navs.find(([id]) => id === view)?.[1]}
            </b>
          </span>
          <div className="header-right">
            <span className="private-dot" /> A space just for you{" "}
            <button
              className="header-avatar"
              onClick={() => (token ? nav("profile") : setAuthOpen(true))}
            >
              {name ? name[0].toUpperCase() : "S"}
            </button>
          </div>
        </header>
        <main>
          {view === "measure" && (
            <PhotoMeasurements initialMode={measureMode} initialUnit={measurement.unit}
              onApply={applyMeasurements} onExit={() => nav(measureOrigin)} />
          )}
          {view === "home" && (
            <>
              <section className="play-hero">
                <div className="play-hero-copy">
                  <span className="sticker">YOUR IDEA STARTS HERE</span>
                  <h1>
                    Make clothes that feel like <em>you.</em>
                  </h1>
                  <p>
                    Measure from a photo, try your design in 3D and share
                    the details with your tailor.
                  </p>
                  <div className="hero-actions">
                    <button className="primary" onClick={() => nav("measure")}>
                      <Camera size={18} /> Measure from photo
                    </button>
                    <button className="secondary" onClick={create}>
                      <Plus size={18} /> Create a design
                    </button>
                    <button className="secondary" onClick={() => nav("avatar")}>
                      <Box size={18} /> Open 3D Fitting Room
                    </button>
                  </div>
                  <div className="hero-proof">
                    <span>
                      <Check size={14} /> Your measurements
                    </span>
                    <span>
                      <Check size={14} /> Your favorite shades
                    </span>
                    <span>
                      <Check size={14} /> Your design
                    </span>
                  </div>
                </div>
                <div className="play-hero-art">
                  <span className="art-word">PLAY</span>
                  <Mascot variant="maker" />
                  <div className="hero-sticker-note">
                    Made by you,
                    <br />
                    not by a template.
                  </div>
                  <div className="fabric-swatch">
                    <span />
                    COLOR OF THE DAY<small>burnt orange · bold & warm</small>
                  </div>
                </div>
              </section>
              <section className="studio-shortcuts">
                <button className="studio-shortcut to-studio" onClick={create}>
                  <Scissors size={24} />
                  <strong>
                    Design
                    <br />
                    Studio
                  </strong>
                  <span>Turn an inspiration into garment details.</span>
                  <ArrowUpRight size={18} />
                </button>
                <button
                  className="studio-shortcut to-avatar"
                  onClick={() => nav("avatar")}
                >
                  <Box size={24} />
                  <strong>
                    3D Fitting
                    <br />
                    Room
                  </strong>
                  <span>Build an avatar and try your outfit.</span>
                  <ArrowUpRight size={18} />
                </button>
                <button
                  className="studio-shortcut to-color"
                  onClick={() => nav("color")}
                >
                  <Palette size={24} />
                  <strong>
                    Personal
                    <br />
                    Color
                  </strong>
                  <span>Compare shades on your own selfie.</span>
                  <ArrowUpRight size={18} />
                </button>
                <button
                  className="studio-shortcut to-beauty"
                  onClick={() => nav("beauty")}
                >
                  <Sparkles size={24} />
                  <strong>
                    Beauty
                    <br />
                    Studio
                  </strong>
                  <span>Play with makeup shades privately.</span>
                  <ArrowUpRight size={18} />
                </button>
              </section>
              <section className="stats">
                <div>
                  <div className="stat-icon">
                    <Shirt size={22} />
                  </div>
                  <div>
                    <strong>{String(designs.length).padStart(2, "0")}</strong>
                    <span>Designs in your collection</span>
                  </div>
                </div>
                <div>
                  <div className="stat-icon">
                    <Ruler size={22} />
                  </div>
                  <div>
                    <strong>
                      {profiles.length
                        ? `${profiles.length} fit version${profiles.length > 1 ? "s" : ""}`
                        : "Your fit, your way"}
                    </strong>
                    <span>
                      {profiles.length
                        ? "Saved SilaiID measurements"
                        : "Create your personal SilaiID"}
                    </span>
                  </div>
                  <button
                    aria-label="Open measurements"
                    onClick={() => nav("profile")}
                  >
                    <ArrowUpRight size={20} />
                  </button>
                </div>
                <div>
                  <div className="stat-icon">
                    <Scissors size={22} />
                  </div>
                  <div>
                    <strong>{String(ready).padStart(2, "0")}</strong>
                    <span>Ready for your tailor</span>
                  </div>
                </div>
              </section>
              <div className="section-heading">
                <div>
                  <h2>
                    Your design collection <span>{designs.length}</span>
                  </h2>
                  <p>A few ideas today. Your favorite outfits tomorrow.</p>
                </div>
                <button className="text-button" onClick={() => nav("designs")}>
                  View all designs <ArrowRight size={17} />
                </button>
              </div>
              <div className="design-grid">
                {designs.slice(0, 3).map((d) => (
                  <DesignCard key={d.id} d={d} onOpen={() => open(d)} />
                ))}
                <button className="new-card" onClick={create}>
                  <Mascot variant="bird" />
                  <h3>
                    {designs.length
                      ? "Room for another idea"
                      : "Your next favorite starts here"}
                  </h3>
                  <p>Upload an inspiration. Add your touch. Make it yours.</p>
                  <b>
                    Create a new design <ArrowUpRight size={15} />
                  </b>
                </button>
                {!designs.length && (
                  <div className="journey">
                    <div className="eyebrow">
                      A SIMPLE PATH TO YOUR PERFECT FIT
                    </div>
                    {[
                      [
                        "01",
                        "Find your inspiration",
                        "A photograph, a detail, an idea.",
                      ],
                      [
                        "02",
                        "Make it personal",
                        "Choose the details and add your SilaiID.",
                      ],
                      [
                        "03",
                        "Bring it to life",
                        "Take a clear design card to your tailor.",
                      ],
                    ].map(([n, t, p]) => (
                      <div key={n}>
                        <span>{n}</span>
                        <section>
                          <h3>{t}</h3>
                          <p>{p}</p>
                        </section>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="bottom-note">
                <Leaf size={16} />
                <span>
                  Thoughtful designs. Better fits. Clothes you’ll love for
                  longer.
                </span>
                <span className="made">CRAFTED FOR BANGLADESH</span>
              </div>
            </>
          )}

          {view === "avatar" && (
            <AvatarStudio
              api={api}
              token={token}
              profiles={profiles}
              designs={designs}
              design={design}
              colorProfile={colorProfile}
              onAuth={() => setAuthOpen(true)}
              onOpenDesign={(id) => {
                const found = designs.find((item) => item.id === id);
                if (found) open(found);
              }}
              onOpenProfile={() => nav("profile")}
              onColorStudio={() => nav("color")}
              onTryOn={() => nav("tryon")}
            />
          )}

          {view === "designs" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">IDEAS WORTH KEEPING</div>
                  <h1>Your design collection.</h1>
                  <p>Pick up where you left off, or dream up something new.</p>
                </div>
                <button className="primary" onClick={create}>
                  <Plus size={18} />
                  Create a design
                </button>
              </div>
              <div className="tabs">
                {["All designs", "Drafts", "Tailor-ready"].map((f) => (
                  <button
                    className={filter === f ? "selected" : ""}
                    onClick={() => setFilter(f)}
                    key={f}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="design-grid">
                {designs
                  .filter(
                    (d) =>
                      filter === "All designs" ||
                      (filter === "Drafts"
                        ? d.status === "Draft"
                        : d.status === "Ready"),
                  )
                  .map((d) => (
                    <DesignCard key={d.id} d={d} onOpen={() => open(d)} />
                  ))}
                <button className="new-card" onClick={create}>
                  <Mascot variant="bird" />
                  <h3>Something new, something you.</h3>
                  <p>Start your next design.</p>
                </button>
              </div>
            </>
          )}

          {view === "studio" && (
            <>
              <div className="studio-top">
                <button className="text-button" onClick={() => nav("designs")}>
                  <ArrowLeft size={17} /> Back to designs
                </button>
                <span className="pill">
                  {dirty
                    ? "Unsaved changes · retained in this tab"
                    : design.status || "New design"}
                </span>
              </div>
              <div className="page-heading compact">
                <div>
                  <div className="eyebrow">YOUR PERSONAL DESIGN STUDIO</div>
                  <h1>
                    Every detail, <em>your choice.</em>
                  </h1>
                </div>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    work(async () => {
                      await save();
                      tell("Design saved to your collection.");
                    })
                  }
                >
                  Save draft
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    work(async () => {
                      const selected = dirty || !active ? await save() : design;
                      completeLook({
                        design_id: selected.id || active,
                        design_version: selected.versions?.length || 0,
                      });
                    })
                  }
                >
                  Complete this design
                </button>
              </div>
              <div className="steps">
                {["Inspiration", "Customize", "Review & export"].map((s, i) => (
                  <button
                    key={s}
                    className={step === i ? "current" : ""}
                    onClick={() => setStep(i)}
                  >
                    <span>{step > i ? <Check size={14} /> : i + 1}</span>
                    {s}
                  </button>
                ))}
              </div>
              {step === 0 ? (
                <div className="upload-layout">
                  <section className="panel">
                    <div className="eyebrow">THE START OF SOMETHING YOURS</div>
                    <h2>What’s inspiring you?</h2>
                    <p>
                      Measure a garment you’re wearing, upload inspiration, or start from scratch.
                    </p>
                    <button className="secondary full" onClick={() => nav("copy-garment")}>
                      <Camera size={17} /> Copy garment from photo
                    </button>
                    <input
                      ref={input}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (!token) {
                          setAuthOpen(true);
                          tell("Sign in before uploading your photograph.");
                          return;
                        }
                        work(async () => {
                          const form = new FormData();
                          form.append("file", file);
                          const r = await api("/inspirations", "POST", form);
                          setDesign({
                            ...design,
                            inspiration_id: r.id,
                            analysis_review_id: null,
                          });
                          tell(
                            "Inspiration saved privately. Request AI suggestions or continue manually.",
                          );
                        });
                      }}
                    />
                    <button
                      className="dropzone"
                      onClick={() => input.current?.click()}
                      disabled={busy}
                    >
                      {preview ? (
                        <img src={preview} alt="Your inspiration" />
                      ) : (
                        <>
                          <Upload size={30} />
                          <h3>Choose your inspiration</h3>
                          <span>JPEG, PNG or WebP · up to 10 MB</span>
                        </>
                      )}
                    </button>
                    {design.inspiration_id ? (
                      <VisionAnalysis
                        key={design.inspiration_id}
                        inspirationId={design.inspiration_id}
                        api={api}
                        onApply={(fields) => {
                          setDesign((current) => ({ ...current, ...fields }));
                          setStep(1);
                          tell(
                            "Reviewed suggestions applied. Check the design choices before saving.",
                          );
                        }}
                      />
                    ) : (
                      <div className="info">
                        <ImageIcon size={19} />
                        <div>
                          <strong>You’re the designer.</strong>
                          <p>
                            Upload an inspiration to request real garment
                            analysis, or choose every detail in the manual
                            editor.
                          </p>
                        </div>
                      </div>
                    )}
                    <button className="primary full" onClick={() => setStep(1)}>
                      {" "}
                      {preview
                        ? "Continue to manual editor"
                        : "Start with a blank canvas"}{" "}
                      <ArrowRight size={17} />
                    </button>
                  </section>
                  <div className="upload-illustration">
                    <Garment />
                    <Mascot variant="bird" />
                    <span>
                      From a spark of inspiration
                      <br />
                      to a design that’s all yours.
                    </span>
                  </div>
                </div>
              ) : step === 1 ? (
                <div className="studio-grid">
                  <section className="preview-panel">
                    <div className="preview-label">
                      <span>YOUR DESIGN</span>
                      <span>FRONT VIEW</span>
                    </div>
                    <Garment design={design} />
                    <div className="preview-footer">
                      <span style={{ background: design.color }} />
                      {design.color.toUpperCase()}
                      <small>
                        Illustrative preview · not a cutting pattern
                      </small>
                    </div>
                    {preview && (
                      <details>
                        <summary>View original inspiration</summary>
                        <img
                          className="reference"
                          src={preview}
                          alt="Uploaded garment inspiration"
                        />
                      </details>
                    )}
                    <button
                      className="secondary full"
                      onClick={() => nav("avatar")}
                    >
                      <Box size={16} /> Preview in 3D Fitting Room
                    </button>
                  </section>
                  <section className="editor panel">
                    <button className="text-button" onClick={() => nav("copy-garment")}>
                      <Camera size={17} /> Copy garment from photo
                    </button>
                    <GarmentDimensions design={design} />
                    <label>
                      Design name
                      <input
                        maxLength={100}
                        value={design.name}
                        onChange={(e) =>
                          setDesign({ ...design, name: e.target.value })
                        }
                      />
                    </label>
                    <div className="form-pair">
                      {[
                        ["garment", "Garment", ["Kameez", "Kurti", "Dress", "Top", "Other"]],
                        [
                          "silhouette",
                          "Silhouette",
                          ["Straight", "A-line", "Flared"],
                        ],
                      ].map(([key, label, opts]) => (
                        <label key={key as string}>
                          {label as string}
                          <select
                            value={design[key as string]}
                            onChange={(e) =>
                              setDesign({
                                ...design,
                                [key as string]: e.target.value,
                              })
                            }
                          >
                            {(opts as string[]).map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                    <Choice
                      title="Neckline"
                      values={["Round", "V-neck", "Square", "Boat", "Collar"]}
                      value={design.neckline}
                      onChange={(v) => setDesign({ ...design, neckline: v })}
                    />
                    <Choice
                      title="Sleeve length"
                      values={["Full", "Three-quarter", "Short", "Sleeveless"]}
                      value={design.sleeves}
                      onChange={(v) => setDesign({ ...design, sleeves: v })}
                    />
                    <Choice
                      title="Sleeve style"
                      values={[
                        "Unknown",
                        "Straight",
                        "Bell",
                        "Puff",
                        "Gathered",
                        "Other",
                        "Not visible",
                      ]}
                      value={design.sleeve_style || "Unknown"}
                      onChange={(v) =>
                        setDesign({ ...design, sleeve_style: v })
                      }
                    />
                    <label>Decoration</label>
                    <div className="choices">
                      <div>
                        {[
                          "embroidery",
                          "lace",
                          "print",
                          "plain",
                          "other",
                          "unknown",
                          "not_visible",
                        ].map((v) => (
                          <button
                            type="button"
                            key={v}
                            aria-pressed={(design.decoration || []).includes(v)}
                            className={
                              (design.decoration || []).includes(v)
                                ? "chosen"
                                : ""
                            }
                            onClick={() =>
                              setDesign({
                                ...design,
                                decoration: (design.decoration || []).includes(
                                  v,
                                )
                                  ? design.decoration.filter(
                                      (d: string) => d !== v,
                                    )
                                  : [...(design.decoration || []), v],
                              })
                            }
                          >
                            {v.replaceAll("_", " ")}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label>Color palette</label>
                    <div className="swatches">
                      {palettes.map((c) => (
                        <button
                          aria-label={"Choose " + c}
                          aria-pressed={design.color === c}
                          key={c}
                          style={{ background: c }}
                          className={design.color === c ? "chosen" : ""}
                          onClick={() => setDesign({ ...design, color: c })}
                        >
                          {design.color === c && <Check size={17} />}
                        </button>
                      ))}
                      <input
                        aria-label="Custom color"
                        type="color"
                        value={design.color}
                        onChange={(e) =>
                          setDesign({ ...design, color: e.target.value })
                        }
                      />
                    </div>
                    {colorProfile &&
                      Array.isArray(colorProfile.colors) &&
                      colorProfile.colors.length > 0 && (
                        <div className="design-palette-colors">
                          <span>Your palette · {colorProfile.subtype}</span>
                          <div>
                            {colorProfile.colors
                              .slice(0, 8)
                              .map((color: Item) => (
                                <button
                                  key={color.hex}
                                  title={`${color.name} ${color.hex}`}
                                  aria-label={`Use palette color ${color.name}`}
                                  style={{ background: color.hex }}
                                  className={
                                    design.color === color.hex ? "chosen" : ""
                                  }
                                  onClick={() => applyPaletteColor(color)}
                                >
                                  {design.color === color.hex && (
                                    <Check size={14} />
                                  )}
                                </button>
                              ))}
                          </div>
                          <button
                            className="text-button"
                            onClick={() =>
                              applyPaletteColor(
                                colorProfile.favorites?.[0] ||
                                  colorProfile.colors[0],
                              )
                            }
                          >
                            Use my color palette
                          </button>
                        </div>
                      )}
                    <div className="form-pair">
                      <label>
                        Fabric preference
                        <input
                          value={design.fabric}
                          maxLength={100}
                          onChange={(e) =>
                            setDesign({ ...design, fabric: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        Surface detail
                        <select
                          value={design.pattern}
                          onChange={(e) =>
                            setDesign({ ...design, pattern: e.target.value })
                          }
                        >
                          {[
                            "Plain",
                            "Floral",
                            "Geometric",
                            "Striped",
                            "Embroidery",
                          ].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <ConstructionEditor design={design} onChange={setDesign} />
                    <label>
                      A note for your tailor
                      <textarea
                        maxLength={2000}
                        placeholder="Neckline depth, extra room, finishing touches…"
                        value={design.notes}
                        onChange={(e) =>
                          setDesign({ ...design, notes: e.target.value })
                        }
                      />
                    </label>
                    <button className="primary full" onClick={() => setStep(2)}>
                      Review my design <ArrowRight size={17} />
                    </button>
                  </section>
                </div>
              ) : (
                <div className="review-grid">
                  <section className="panel">
                    <div className="eyebrow">ONE LAST LOOK</div>
                    <h2>{design.name}</h2>
                    <div className="review-design">
                      <Garment design={design} small />
                      <dl>
                        {[
                          "garment",
                          "silhouette",
                          "neckline",
                          "sleeves",
                          "fabric",
                          "pattern",
                        ].map((k) => (
                          <div key={k}>
                            <dt>{k}</dt>
                            <dd>{design[k]}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    <p>{design.notes || "No additional tailoring notes."}</p>
                    <hr />
                    <GarmentDimensions design={design} />
                    <h3>Your SilaiID</h3>
                    {profiles.length ? (
                      <>
                        <select
                          aria-label="Measurement version"
                          value={profileId}
                          onChange={(e) => setProfileId(e.target.value)}
                        >
                          {profiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} · version {p.version}
                            </option>
                          ))}
                        </select>
                        {selectedProfile && (
                          <div className="measure-summary">
                            {measures.map((k) => (
                              <span key={k}>
                                {k}
                                <b>{selectedProfile[k]} cm</b>
                                {selectedProfile.photo_estimates?.includes(k) && <small>Photo estimate</small>}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="info">
                        <p>
                          Add and approve your measurements before exporting.
                        </p>
                        <button
                          className="text-button"
                          onClick={() => nav("profile")}
                        >
                          Create my SilaiID <ArrowRight size={16} />
                        </button>
                      </div>
                    )}
                    <div className="info">
                      <p>
                        Confirm these selections and the selected measurement
                        version. Your saved card will preserve this exact
                        snapshot.
                      </p>
                    </div>
                    <button
                      className="primary full"
                      disabled={busy || !profileId}
                      onClick={() =>
                        work(async () => {
                          const d = await save();
                          const confirmed = await api(
                            `/designs/${d.id}/confirm`,
                            "POST",
                            { measurement_id: profileId, approved: true },
                          );
                          setDesign(confirmed);
                          await refresh();
                          tell(
                            "Design confirmed. Your tailoring card is ready.",
                          );
                        })
                      }
                    >
                      <Check size={17} />
                      Confirm design & measurements
                    </button>
                  </section>
                  <section className="panel export-panel">
                    <div className="export-icon">
                      <Scissors size={30} />
                    </div>
                    <div className="eyebrow">READY FOR THE NEXT CHAPTER</div>
                    <h2>
                      A clear brief.
                      <br />A beautiful beginning.
                    </h2>
                    <p>
                      Your tailoring card includes your confirmed design,
                      measurements, fit preference, and personal notes.
                    </p>
                    <button
                      className="primary full"
                      disabled={busy || !design.versions?.length}
                      onClick={() => work(() => download())}
                    >
                      <Download size={18} />
                      Download tailoring card
                    </button>
                    {design.versions?.length > 0 && (
                      <div className="versions">
                        <h3>Confirmed versions</h3>
                        {design.versions.map((v: Item) => (
                          <button
                            className="text-button"
                            key={v.version}
                            onClick={() => work(() => download(v.version))}
                          >
                            Design v{v.version} · Measurement v
                            {v.measurements.version}
                            <Download size={15} />
                          </button>
                        ))}
                      </div>
                    )}
                    <hr />
                    <SpecificationPreview design={design} api={api} />
                    <hr />
                    <TailoringRequests
                      design={design}
                      token={token}
                      api={api}
                    />
                    <details>
                      <summary>
                        Legacy SMS simulation (no messages sent)
                      </summary>
                      <h3>Try the SMS workflow</h3>
                      <p className="small-text">
                        Simulation only. No SMS is sent and no external provider
                        receives your data.
                      </p>
                      <input
                        aria-label="Tailor phone number"
                        placeholder="+8801XXXXXXXXX"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => setConsent(e.target.checked)}
                        />
                        I approve sharing this design reference with this
                        tailor.
                      </label>
                      <button
                        className="secondary full"
                        disabled={busy || !consent || design.status !== "Ready"}
                        onClick={() =>
                          work(async () => {
                            await api(`/designs/${active}/share`, "POST", {
                              phone,
                              consent: true,
                              request_id: crypto.randomUUID(),
                            });
                            await refresh();
                            tell("Simulation recorded. No SMS was sent.");
                          })
                        }
                      >
                        <Send size={16} />
                        Simulate notification
                      </button>
                    </details>
                  </section>
                </div>
              )}
            </>
          )}

          <div style={{ display: view === "look" ? "block" : "none" }}>
            <CompleteMyLook
              api={api}
              token={token}
              active={view === "look"}
              handoff={lookHandoff}
              onAuth={() => setAuthOpen(true)}
              onSource={(source, id) => {
                if (source === "studio" && id) {
                  const selected = designs.find((d) => d.id === id);
                  if (selected) open(selected);
                } else {
                  if (source === "beauty") setBeautySource(id);
                  if (source === "tryon") {
                    setTryonSource(id);
                    setTryonResearch(true);
                    sessionStorage.setItem("silai-tryon-research", "1");
                  }
                  nav(source);
                }
              }}
            />
          </div>
          {view === "beauty" && (
            <BeautyStudio
              initialLookId={beautySource}
              onCompleteLook={(id) => completeLook({ beauty_look_id: id })}
              api={api}
              token={token}
              palette={colorProfile}
              onAuth={() => setAuthOpen(true)}
              onColorStudio={() => nav("color")}
            />
          )}

          {view === "color" && (
            <PersonalColorStudio
              onCompleteLook={() => completeLook({ palette: true })}
              api={api}
              token={token}
              onAuth={() => setAuthOpen(true)}
              onTryBeauty={(profile) => {
                setColorProfile(profile);
                nav("beauty");
                tell("Preferred palette applied as Beauty Studio context.");
              }}
              onUsePalette={(profile) => {
                setColorProfile(profile);
                setStep(1);
                nav("studio");
                tell("Preferred palette applied as Design Studio context.");
              }}
            />
          )}

          {view === "tryon" && (
            <VirtualTryOn
              initialJobId={tryonSource}
              onCompleteLook={(job) =>
                completeLook({ tryon_job_id: job.id, design_id: job.design_id })
              }
              api={api}
              token={token}
              onAuth={() => setAuthOpen(true)}
              onOpenDesign={(id) => {
                const found = designs.find((d) => d.id === id);
                if (found) open(found);
              }}
            />
          )}

          {view === "profile" && (
            <>
              <PhoneVerification token={token} api={api} />
              <SubscriptionPreferences token={token} api={api} />
              <div className="page-heading">
                <div>
                  <div className="eyebrow">THE FOUNDATION OF A BETTER FIT</div>
                  <h1>
                    Meet your <em>SilaiID.</em>
                  </h1>
                  <p>
                    Your measurements, kept together. A little less explaining,
                    a much better fit.
                  </p>
                </div>
                <button className="primary" onClick={() => nav("measure")}>
                  <Camera size={18} /> Measure from photo
                </button>
              </div>
              <div className="profile-grid">
                <form
                  className="panel"
                  onSubmit={(e) => {
                    e.preventDefault();
                    work(async () => {
                      if (!token) {
                        setAuthOpen(true);
                        return;
                      }
                      const p = await api("/profiles", "POST", measurement);
                      await refresh();
                      setProfileId(p.id);
                      tell("A new measurement version has been saved.");
                    });
                  }}
                >
                  <h2>Your measurements</h2>
                  <p>
                    Use body measurements unless marked as a preferred garment
                    dimension.
                  </p>
                  <div className="form-pair">
                    <label>
                      Profile name
                      <input
                        required
                        maxLength={80}
                        value={measurement.name}
                        onChange={(e) =>
                          setMeasurement({
                            ...measurement,
                            name: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      Unit
                      <select
                        value={measurement.unit}
                        onChange={(e) =>
                          setMeasurement(
                            changeMeasurementUnit(measurement, e.target.value),
                          )
                        }
                      >
                        <option value="cm">Centimeters (cm)</option>
                        <option value="in">Inches (in)</option>
                      </select>
                    </label>
                  </div>
                  <MeasurementGuide />
                  <PhotoMeasurementEstimates
                    mode="body"
                    onApply={(reading) =>
                      setMeasurement((current) => ({
                        ...mergeReading(current, reading, current.unit),
                        approved: false,
                      }))
                    }
                  />
                  {measurementWarnings(measurement).map((w) => (
                    <p className="measurement-warning" role="alert" key={w}>
                      {w}
                    </p>
                  ))}
                  <div className="measurement-fields">
                    {measures.map((k) => (
                      <label key={k}>
                        {k}
                        <span>
                          {["sleeve", "length"].includes(k)
                            ? "Preferred garment dimension"
                            : "Body measurement"}
                          {measurement.photo_estimates?.includes(k) && " · Photo estimate"}
                        </span>
                        <div className="unit-input">
                          <input
                            required
                            type="number"
                            min="0.1"
                            max={
                              measurement.unit === "cm"
                                ? k === "shoulder" || k === "sleeve"
                                  ? 150
                                  : k === "length"
                                    ? 250
                                    : 300
                                : k === "shoulder" || k === "sleeve"
                                  ? 59
                                  : k === "length"
                                    ? 98
                                    : 118
                            }
                            step="any"
                            value={measurement[k]}
                            onChange={(e) =>
                              setMeasurement({
                                ...editValue(measurement, k, e.target.value),
                                approved: false,
                              })
                            }
                          />
                          <small>{measurement.unit}</small>
                        </div>
                      </label>
                    ))}
                  </div>
                  <label>
                    Preferred fit
                    <select
                      value={measurement.fit}
                      onChange={(e) =>
                        setMeasurement({ ...measurement, fit: e.target.value })
                      }
                    >
                      {[
                        "Fitted",
                        "Regular",
                        "Comfortable",
                        "Loose",
                        "Relaxed",
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      required
                      checked={measurement.approved}
                      onChange={(e) =>
                        setMeasurement({
                          ...measurement,
                          approved: e.target.checked,
                        })
                      }
                    />
                    I have checked these measurements and approve saving them.
                  </label>
                  <button className="primary full" disabled={busy}>
                    <Check size={17} />
                    Save measurement version
                  </button>
                </form>
                <div>
                  <section className="panel sage-panel">
                    <Ruler size={30} />
                    <h2>A fit that grows with you.</h2>
                    <p>
                      Each update creates a new version. Your past tailoring
                      cards keep the measurements you originally approved.
                    </p>
                    <p>
                      Measurements are stored in centimeters. Ask a trusted
                      tailor to help if you’re unsure.
                    </p>
                  </section>
                  <FitAvatar
                    profiles={profiles}
                    design={design}
                    api={api}
                    token={token}
                  />
                  <section className="panel history-panel">
                    <h3>Measurement history</h3>
                    {!profiles.length && (
                      <p>Your first SilaiID is a few measurements away.</p>
                    )}
                    {profiles.map((p) => (
                      <div className="history-row" key={p.id}>
                        <span className="version-number">{p.version}</span>
                        <div>
                          <strong>{p.name}</strong>
                          <small>
                            {new Date(p.created).toLocaleDateString()} · {p.fit}
                          </small>
                        </div>
                        <button
                          className="text-button"
                          onClick={() => {
                            setMeasurement({ ...p, approved: false });
                            tell(
                              "Version loaded for editing. Saving creates a new version.",
                            );
                          }}
                        >
                          Use values
                        </button>
                      </div>
                    ))}
                  </section>
                </div>
              </div>
            </>
          )}

          {view === "history" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    EVERY OUTFIT TELLS YOU SOMETHING
                  </div>
                  <h1>
                    A better fit, <em>every time.</em>
                  </h1>
                  <p>
                    Keep the little details that make your next outfit even
                    better.
                  </p>
                </div>
              </div>
              <div className="profile-grid">
                <form
                  className="panel"
                  onSubmit={(e) => {
                    e.preventDefault();
                    work(async () => {
                      await api(`/designs/${feedbackDesign}/feedback`, "POST", {
                        fit,
                        notes: fitNotes,
                      });
                      setFitNotes("");
                      await refresh();
                      tell("Your fitting feedback has been saved.");
                    });
                  }}
                >
                  <h2>How did it fit?</h2>
                  <label>
                    Confirmed design
                    <select
                      required
                      value={feedbackDesign}
                      onChange={(e) => setFeedbackDesign(e.target.value)}
                    >
                      <option value="">Choose a design</option>
                      {designs
                        .filter((d) => d.versions.length)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <Choice
                    title="Overall fit"
                    values={["Just right", "Too tight", "Too loose"]}
                    value={fit}
                    onChange={setFit}
                  />
                  <label>
                    What would you keep or change?
                    <textarea
                      value={fitNotes}
                      maxLength={2000}
                      onChange={(e) => setFitNotes(e.target.value)}
                      placeholder="The sleeves were perfect. A little more room at the shoulder next time…"
                    />
                  </label>
                  <button
                    className="primary full"
                    disabled={busy || !feedbackDesign}
                  >
                    Save fit feedback <Check size={17} />
                  </button>
                </form>
                <div>
                  <section className="panel">
                    <h2>Your fitting notes</h2>
                    {!feedback.length && (
                      <p>
                        Once your garment arrives, save what worked and what
                        you’d change.
                      </p>
                    )}
                    {feedback.map((f) => (
                      <div className="feedback-item" key={f.id}>
                        <span className="pill">{f.fit}</span>
                        <h3>
                          {designs.find((d) => d.id === f.design_id)?.name ||
                            "Design"}{" "}
                          · v{f.version}
                        </h3>
                        <p>{f.notes || "No extra notes."}</p>
                        <small>
                          {new Date(f.created).toLocaleDateString()}
                        </small>
                      </div>
                    ))}
                  </section>
                  {notifications.length > 0 && (
                    <section className="panel history-panel">
                      <h3>Notification history</h3>
                      {notifications.map((n) => (
                        <div className="feedback-item" key={n.id}>
                          <strong>{n.phone}</strong>
                          <p>{n.status}</p>
                          <small>
                            Design v{n.version} ·{" "}
                            {new Date(n.created).toLocaleDateString()}
                          </small>
                        </div>
                      ))}
                    </section>
                  )}
                </div>
              </div>
            </>
          )}
        </main>
        <footer>
          <span>silaiD</span> A little inspiration. A perfect expression of you.
          <small>MAKE · PLAY · FIT</small>
          {localHost && (
            <button
              className="text-button"
              onClick={() => {
                const next = !tryonResearch;
                sessionStorage.setItem(
                  "silai-tryon-research",
                  next ? "1" : "0",
                );
                setTryonResearch(next);
              }}
            >
              {tryonResearch
                ? "Local try-on research enabled"
                : "Enable local try-on research"}
            </button>
          )}
        </footer>
      </div>
      {notice && (
        <div role="status" className="toast">
          {notice}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {authOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAuthOpen(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-title"
          >
            <button
              className="close"
              autoFocus
              onClick={() => setAuthOpen(false)}
              aria-label="Close sign in"
            >
              <X />
            </button>
            <Mascot variant="bird" />
            <div className="brand">
              silai<span>D</span>
            </div>
            <div className="eyebrow">YOUR IDEAS DESERVE A HOME</div>
            <h2 id="auth-title">
              {register ? "Make this studio yours." : "Welcome back."}
            </h2>
            <p>Keep your designs and measurements in your private workspace.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                work(async () => {
                  const r = await api(
                    "/auth/" + (register ? "register" : "login"),
                    "POST",
                    Object.fromEntries(form),
                  );
                  sessionStorage.setItem("silai-token", r.token);
                  sessionStorage.setItem("silai-name", r.name);
                  setToken(r.token);
                  setName(r.name);
                  setAuthOpen(false);
                  tell("Welcome to your atelier.");
                });
              }}
            >
              {register && (
                <label>
                  Your name
                  <input
                    name="name"
                    autoComplete="given-name"
                    required
                    maxLength={80}
                  />
                </label>
              )}
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={8}
                  maxLength={128}
                  required
                  placeholder="At least 8 characters"
                />
              </label>
              <button className="primary full" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : register
                    ? "Create my workspace"
                    : "Sign in"}
                <ArrowRight size={17} />
              </button>
            </form>
            <button
              className="text-button auth-toggle"
              onClick={() => setRegister(!register)}
            >
              {register
                ? "Already have an account? Sign in"
                : "New here? Create an account"}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
function Choice({
  title,
  values,
  value,
  onChange,
}: {
  title: string;
  values: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <fieldset className="choices">
      <legend>{title}</legend>
      <div>
        {values.map((v) => (
          <button
            type="button"
            aria-pressed={value === v}
            className={value === v ? "chosen" : ""}
            key={v}
            onClick={() => onChange(v)}
          >
            {v}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
function DesignCard({ d, onOpen }: { d: Item; onOpen: () => void }) {
  return (
    <button className="design-card" onClick={onOpen}>
      <div className="card-art" style={{ background: d.color + "22" }}>
        <span className="card-status">
          {d.status === "Ready" ? "Tailor-ready" : "Draft"}
        </span>
        <Garment design={d} small />
        <span className="card-arrow">
          <ArrowUpRight size={20} />
        </span>
      </div>
      <div className="card-caption">
        <h3>{d.name}</h3>
        <span>
          {d.garment} · {d.neckline} · {d.sleeves} sleeves
        </span>
        <small>
          {new Date(d.updated || d.created).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </small>
      </div>
    </button>
  );
}
