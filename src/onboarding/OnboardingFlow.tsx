// The first-run welcome experience: five polished screens that introduce
// ChankArts Audio Visualizer before dropping a new customer into the studio.

import React, { useEffect, useRef, useState } from "react";
import { registryStats, CATEGORIES, isPremiumVisualizer, visualizersByCategory } from "../visualizers/registry";
import { drawPresetThumbnail } from "../components/Stage";
import { mergeSettings } from "../visualizers/engine/settings";

export interface OnboardingFlowProps {
  onFinish: (opts: { skipped: boolean }) => void;
  onOpenSample: () => void;
}

/** Small animated waveform used as the welcome background. */
function WelcomeWave(): React.ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    const draw = () => {
      const w = (canvas.width = canvas.clientWidth);
      const h = (canvas.height = canvas.clientHeight);
      ctx.clearRect(0, 0, w, h);
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const y =
            h / 2 +
            Math.sin(x * 0.012 + t * (1 + layer * 0.35)) * h * (0.1 + layer * 0.05) *
              (0.7 + 0.3 * Math.sin(t * 0.9 + layer));
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = ["rgba(0,229,255,0.30)", "rgba(122,92,255,0.24)", "rgba(255,45,147,0.18)"][layer];
        ctx.lineWidth = 2.5 - layer * 0.6;
        ctx.stroke();
      }
      t += 0.02;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="onboarding-wave" />;
}

function Thumb(props: { id: string }): React.ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const vis = registryStats() && props.id ? props.id : "";
    void vis;
    if (!canvas) return;
    import("../visualizers/registry").then(({ visualizerById }) => {
      const v = visualizerById(props.id);
      if (v) drawPresetThumbnail(canvas, v.id, mergeSettings(v.defaultSettings), 3.2);
    });
  }, [props.id]);
  return <canvas ref={ref} width={320} height={180} className="onboarding-thumb" />;
}

const STUDIO_AREAS: { icon: string; name: string; desc: string }[] = [
  { icon: "🏠", name: "Home", desc: "Your starting point. Create a new project, import music or reopen an existing project." },
  { icon: "🎵", name: "Media Library", desc: "Import and manage the audio files and artwork used in your compositions." },
  { icon: "✨", name: "Visualizer Studio", desc: "Choose from 66 visualizer presets, customise the effects, and design your video composition." },
  { icon: "🎨", name: "Composition & Artwork", desc: "Combine album artwork with audio-reactive visuals in ten composition styles." },
  { icon: "🅣", name: "Song Title & Artist", desc: "Add and style the song title and artist name - fonts, sizes, colours and positioning." },
  { icon: "⭐", name: "Branding", desc: "Add your own logo to the composition." },
  { icon: "🎤", name: "Lyrics Studio", desc: "Create synchronised lyrics using imported LRC/SRT files or the timeline editor." },
  { icon: "💾", name: "My Presets", desc: "Access your saved visualizer and composition presets." },
  { icon: "📁", name: "My Projects", desc: "Save, organise and reopen your creative projects." },
  { icon: "🎬", name: "Export Video", desc: "Render the finished composition as a video and save or share it." },
  { icon: "⚙️", name: "Settings", desc: "Manage application preferences and studio configuration." },
];

export function OnboardingFlow(props: OnboardingFlowProps): React.ReactElement {
  const stats = registryStats();
  const [screen, setScreen] = useState(0);
  const total = 5;

  const finish = (skipped: boolean) => props.onFinish({ skipped });

  return (
    <div className="onboarding">
      <div className="onboarding-card">
        <div className="onboarding-progress">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`onboarding-dot${i === screen ? " active" : ""}`} />
          ))}
          <div className="grow" />
          <button className="btn ghost small" onClick={() => finish(true)}>
            Skip
          </button>
        </div>

        {screen === 0 ? (
          <div className="onboarding-screen">
            <WelcomeWave />
            <div className="onboarding-hero">
              <div className="brand" style={{ justifyContent: "center" }}>
                <div className="logo" />
                <div className="name" style={{ fontSize: 20 }}>
                  ChankArts <em>Audio Visualizer</em>
                </div>
              </div>
              <div className="onboarding-tagline">FEEL THE SOUND. SEE THE MUSIC.</div>
              <p>
                Welcome to your creative studio.
                <br />
                Turn your music into stunning audio-reactive visual experiences.
                <br />
                Designed for musicians, independent artists and music producers.
              </p>
              <h2>Let&apos;s get your studio ready.</h2>
              <button className="btn primary" onClick={() => setScreen(1)}>
                Start Exploring
              </button>
              <div className="onboarding-made">Made in India 🇮🇳</div>
            </div>
          </div>
        ) : null}

        {screen === 1 ? (
          <div className="onboarding-screen">
            <h1>Your studio, explained</h1>
            <p className="muted">Here is where everything lives.</p>
            <div className="onboarding-grid">
              {STUDIO_AREAS.map((a) => (
                <div key={a.name} className="onboarding-area">
                  <div className="onboarding-area-icon">{a.icon}</div>
                  <div>
                    <b>{a.name}</b>
                    <div className="muted">{a.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {screen === 2 ? (
          <div className="onboarding-screen">
            <h1>Create your first project</h1>
            <p className="muted">A professional music video in eight simple steps.</p>
            <div className="onboarding-steps">
              {[
                "Import an audio track",
                "Select a visualizer",
                "Customise its appearance",
                "Add album artwork",
                "Add song title and artist",
                "Add a logo if you like",
                "Preview the composition",
                "Export your video",
              ].map((s, i) => (
                <div key={s} className="onboarding-step">
                  <span>{i + 1}</span>
                  {s}
                </div>
              ))}
            </div>
            <div className="onboarding-note">
              Lyrics are optional - you can make a professional music visualizer
              without creating a lyric video.
            </div>
          </div>
        ) : null}

        {screen === 3 ? (
          <div className="onboarding-screen">
            <h1>Meet the visualizers</h1>
            <p className="muted">
              {stats.total} presets across {CATEGORIES.length} families - every one
              with its own visual behaviour. {stats.standard} are included;{" "}
              {stats.premium} are Premium designs you can preview freely (exporting
              those requires a licence).
            </p>
            <div className="onboarding-thumbs">
              {CATEGORIES.slice(0, 6).map((cat) => {
                const v = visualizersByCategory(cat)[0];
                return v ? (
                  <div key={cat} className="onboarding-thumb-card">
                    <Thumb id={v.id} />
                    <div>
                      <b>{v.name}</b>
                      <div className="muted">
                        {cat}
                        {isPremiumVisualizer(v) ? " · Premium" : ""}
                      </div>
                    </div>
                  </div>
                ) : null;
              })}
            </div>
          </div>
        ) : null}

        {screen === 4 ? (
          <div className="onboarding-screen">
            <h1>Your first export</h1>
            <p className="muted">
              Export creates a complete MP4 video containing your music and the
              visuals - ready to share anywhere.
            </p>
            <div className="onboarding-grid">
              <div className="onboarding-area">
                <div className="onboarding-area-icon">🖥️</div>
                <div>
                  <b>Landscape (16:9)</b>
                  <div className="muted">YouTube, desktop - 480p, 720p, 1080p</div>
                </div>
              </div>
              <div className="onboarding-area">
                <div className="onboarding-area-icon">📱</div>
                <div>
                  <b>Portrait (9:16)</b>
                  <div className="muted">Reels, Shorts, TikTok</div>
                </div>
              </div>
              <div className="onboarding-area">
                <div className="onboarding-area-icon">⬛</div>
                <div>
                  <b>Square (1:1)</b>
                  <div className="muted">Square music posts and promotions</div>
                </div>
              </div>
              <div className="onboarding-area">
                <div className="onboarding-area-icon">📂</div>
                <div>
                  <b>Find your video</b>
                  <div className="muted">
                    Exported files are saved to the folder you choose - use
                    &quot;Open Output Folder&quot; when the export completes.
                  </div>
                </div>
              </div>
            </div>
            <div className="onboarding-note">
              Nothing is exported automatically - you stay in control. Add your own
              optional watermark from the Overlays panel if you want one.
            </div>
          </div>
        ) : null}

        <div className="onboarding-actions">
          <button
            className="btn ghost"
            onClick={() => setScreen((s) => Math.max(0, s - 1))}
            disabled={screen === 0}
          >
            Back
          </button>
          {screen < total - 1 ? (
            <button className="btn primary" onClick={() => setScreen((s) => s + 1)}>
              Continue
            </button>
          ) : (
            <>
              <button className="btn" onClick={props.onOpenSample}>
                Explore the Sample Project
              </button>
              <button className="btn primary" onClick={() => finish(false)}>
                Start with a Blank Project
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
