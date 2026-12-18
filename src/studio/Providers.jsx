import React, { useState, useEffect } from "react";
import {
  KeyRound,
  Sparkles,
  RefreshCw,
  Box,
  Search,
  ScanEye,
  ExternalLink,
} from "lucide-react";
const api = window.scout;

export function Research({ answer, project, run }) {
  const source = (url, label, key) => (
    <button
      type="button"
      className="studio-citation"
      key={key}
      title={url}
      aria-label={"Open reference in browser · " + url}
      onClick={() =>
        run("Opening reference", () => api.studioReference(project.id, url))
      }
    >
      {label}
      <ExternalLink size={12} />
    </button>
  );
  const used = new Set(answer.researchSegments?.map((part) => part.url));
  return (
    <div className="studio-research">
      <p>{answer.summary}</p>
      <details>
        <summary>
          <Search size={13} />{" "}
          {answer.provider === "local"
            ? "Project evidence"
            : "References · " + answer.sources.length}
        </summary>
        <p>
          {answer.provider} {answer.model}
        </p>
        <p className="studio-research-copy">
          {answer.researchSegments?.length
            ? answer.researchSegments.map((part, i) =>
                part.url ? source(part.url, part.text, i) : part.text,
              )
            : answer.research || "Web research was off."}
        </p>
        {answer.provider !== "local" && !!answer.research && (
          <p>
            Check each reference before relying on it. Links open in your
            browser.
          </p>
        )}
        {answer.sources
          .filter((url) => !used.has(url))
          .map((url) => source(url, url, url))}
      </details>
    </div>
  );
}

export function Key({ provider, configured, run, configure }) {
  const [key, setKey] = useState("");
  return (
    <details open={!configured} className="studio-key">
      <summary>
        <KeyRound size={14} />{" "}
        {configured ? "Session key set" : "Set a session key"}
      </summary>
      <div className="studio-inline">
        <input
          type="password"
          autoComplete="off"
          placeholder="API key"
          aria-label={provider + " session key"}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <button
          className="button"
          disabled={!key.trim() && !configured}
          onClick={() =>
            run("Saving key", async () => {
              configure(await api.studioKey(provider, key));
              setKey("");
            })
          }
        >
          {key.trim() || !configured ? "Set" : "Clear"}
        </button>
      </div>
      <p className="studio-small">
        Held in memory until you quit. Provider usage is billed separately.
      </p>
    </details>
  );
}
export function Designer({
  options,
  configure,
  run,
  project,
  trace,
  brief,
  edit,
  accept,
  current,
  currentId,
  answer,
  service,
  setService,
  blocked,
  review,
  captureReview,
  canCapture,
  updateReview,
}) {
  const { provider, model, search, attach } = service;
  const [refineId, setRefineId] = useState(null);
  useEffect(() => {
    setRefineId(null);
  }, [currentId, provider]);
  const refine = !!current && refineId === currentId;
  const codex = provider === "codex";
  return (
    <section className="studio-section">
      <h2>{review ? "Review this view" : "Creative direction"}</h2>
      <label>
        Design service
        <select
          aria-label="Design service"
          value={provider}
          onChange={(e) =>
            setService({ ...service, provider: e.target.value, model: "" })
          }
        >
          <option value="codex">ChatGPT via Codex</option>
          <option value="openai">OpenAI API</option>
          <option value="claude">Claude API</option>
        </select>
      </label>
      {codex ? (
        <p className="studio-small">
          Uses your Codex CLI sign-in and usage limits. An attached PNG stays in
          the local app data folder.
        </p>
      ) : (
        <Key
          key={provider}
          provider={provider}
          configured={options.configured[provider]}
          run={run}
          configure={configure}
        />
      )}
      <details>
        <summary>Model settings</summary>
        <label>
          Model ID
          <input
            value={model}
            placeholder={options.models[provider] || "Codex default"}
            onChange={(e) => setService({ ...service, model: e.target.value })}
          />
        </label>
      </details>
      {review ? (
        <div className="render-review">
          <label>
            Capture layout
            <select
              aria-label="Capture layout"
              value={review.layout}
              disabled={!canCapture}
              onChange={(e) => captureReview(e.target.value, review.brief)}
            >
              <option value="single">Current view</option>
              <option value="sheet">Front, side, rear and top</option>
            </select>
          </label>
          <img src={review.image} alt="Render to send" />
          <label>
            Review question
            <textarea
              aria-label="Review question"
              rows={4}
              maxLength={8000}
              value={review.brief}
              onChange={(e) =>
                updateReview({ ...review, brief: e.target.value, result: null })
              }
            />
          </label>
          <p className="studio-small">
            One request with this captured PNG, your question and design review
            instructions. Web search is off. Provider usage applies.
          </p>
          <button
            className="button primary"
            disabled={
              !review.brief.trim() || (!codex && !options.configured[provider])
            }
            onClick={() =>
              run("Reviewing render", async () => {
                const result = await api.studioReview({
                  id: project.id,
                  provider,
                  model,
                  image: review.image,
                  brief: review.brief,
                });
                updateReview({ ...review, result });
              })
            }
          >
            <ScanEye size={15} />
            Send render for review
          </button>
          {review.result && (
            <div className="studio-research" role="note">
              <strong>
                {review.result.provider} {review.result.model}
              </strong>
              <p>{review.result.feedback}</p>
            </div>
          )}
          <button className="button" onClick={() => updateReview(null)}>
            Back to brief
          </button>
        </div>
      ) : (
        <>
          <label>
            Brief to send
            <textarea
              aria-label="Brief to send"
              rows={6}
              maxLength={8000}
              value={brief}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <label className="studio-check">
            <input
              type="checkbox"
              checked={search}
              onChange={(e) =>
                setService({ ...service, search: e.target.checked })
              }
            />
            Research public references first
          </label>
          <label className="studio-check">
            <input
              type="checkbox"
              checked={attach}
              onChange={(e) =>
                setService({ ...service, attach: e.target.checked })
              }
            />
            Include selected artwork
          </label>
          {current && (
            <label className="studio-check">
              <input
                type="checkbox"
                checked={refine}
                onChange={(e) =>
                  setRefineId(e.target.checked ? currentId : null)
                }
              />
              Refine current model
            </label>
          )}
          {refine && (
            <p className="studio-small">
              Includes the current family, measurements, color, edge detail and
              shape in the design request. The outline may reveal your mark even
              with the image unchecked. A successful build saves a new revision
              and keeps the other models.
            </p>
          )}
          {attach && trace?.source && (
            <div className="studio-payload">
              <img src={trace.source} alt="Artwork to send" />
              <span>192 × 192 PNG</span>
            </div>
          )}
          <p className="studio-small">
            {search
              ? "Two requests. Public web searches may include details from the brief."
              : "One design request without web search."}{" "}
            Sends the brief, design rules{attach ? " and this image" : ""}. No
            repository files are attached.
          </p>
          <button
            className="button primary full"
            disabled={
              blocked ||
              (!codex && !options.configured[provider]) ||
              !brief.trim() ||
              (attach && !trace?.source)
            }
            onClick={() =>
              run(
                search ? "Researching and designing" : "Generating concepts",
                async () => {
                  const result = await api.studioConcepts({
                    id: project.id,
                    provider,
                    model,
                    search,
                    image: attach ? trace.source : null,
                    revision: refine ? current : undefined,
                    brief,
                  });
                  await accept(result, refine);
                  setRefineId(null);
                },
              )
            }
          >
            <Sparkles size={16} />
            {refine ? "Send & refine model" : "Send & generate models"}
          </button>
          {answer && <Research answer={answer} project={project} run={run} />}
        </>
      )}
    </section>
  );
}

export function Sculpt({
  options,
  configure,
  run,
  project,
  prompt,
  image,
  setPrompt,
  task,
  keep,
  setTask,
  load,
  uncertain,
  setUncertain,
}) {
  const [id, setId] = useState(task?.id || "");
  const [useImage, setUseImage] = useState(false);
  const [review, setReview] = useState(false);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    setReview(false);
    setAgain(false);
  }, [image, useImage, prompt]);
  const busy = task && ["PENDING", "IN_PROGRESS"].includes(task.status);
  const submit = (job) =>
    run(job.id ? "Checking sculpture" : "Submitting sculpture", async () => {
      const reviewed = review;
      setAgain(false);
      setReview(false);
      let result;
      try {
        result = await api.studioSculpt({
          ...job,
          project: project.id,
          reviewed,
          reviewedImage: reviewed && !!job.image,
        });
      } catch (error) {
        if (!job.id && error.message.includes("Meshy submission unconfirmed."))
          setUncertain(true);
        throw error;
      }
      setUncertain(false);
      setTask(result);
      setId(result.id);
    });
  return (
    <section className="studio-section">
      <h2>Meshy sculpture</h2>
      <p>
        Generate a textured promotional GLB from a description or a selected
        image. Check size and printability separately.
      </p>
      <Key
        provider="meshy"
        configured={options.configured.meshy}
        run={run}
        configure={configure}
      />
      <label>
        Sculpture source
        <select
          value={useImage ? "image" : "text"}
          onChange={(e) => setUseImage(e.target.value === "image")}
        >
          <option value="text">Written prompt</option>
          <option value="image">Selected artwork</option>
        </select>
      </label>
      {useImage ? (
        <>
          {image ? (
            <div className="render-review">
              <img src={image} alt="Artwork to send to Meshy" />
            </div>
          ) : (
            <p>Choose a readable image first.</p>
          )}
          <p className="studio-small">
            Meshy receives this PNG and generation settings. It estimates hidden
            surfaces from a single view. Check the crop for names or other
            details before sending. Texture generation uses provider credits.
          </p>
        </>
      ) : (
        <>
          <label>
            Prompt to send
            <textarea
              aria-label="Prompt to send"
              value={prompt}
              rows={7}
              maxLength={600}
              onChange={(e) => {
                setPrompt(e.target.value);
                setReview(false);
              }}
            />
          </label>
          <p className="studio-small">
            Only the prompt goes to Meshy. This uses Meshy 7.5 with texture
            generation and costs provider credits.
          </p>
        </>
      )}
      {uncertain && (
        <p className="studio-warning" role="alert">
          A task may already be running. Check your Meshy dashboard first. Paste
          its ID below to resume without starting another task.
        </p>
      )}
      {(task || uncertain) && !busy && (
        <label className="studio-check">
          <input
            type="checkbox"
            checked={again}
            onChange={(e) => setAgain(e.target.checked)}
          />
          Start a separate paid task
        </label>
      )}
      <label className="studio-check">
        <input
          type="checkbox"
          checked={review}
          onChange={(e) => setReview(e.target.checked)}
        />
        {useImage
          ? "I reviewed the image and credit use"
          : "I reviewed the prompt and credit use"}
      </label>
      <button
        className="button primary full"
        disabled={
          !review ||
          !options.configured.meshy ||
          (useImage ? !image : !prompt.trim()) ||
          busy ||
          ((!!task || uncertain) && !again)
        }
        onClick={() => submit(useImage ? { image } : { prompt })}
      >
        <Box size={15} />
        Start Meshy generation
      </button>
      <hr />
      <label>
        Meshy task ID
        <input
          value={id}
          placeholder="Paste a task ID to resume"
          onChange={(e) => setId(e.target.value.trim())}
        />
      </label>
      <button
        className="button full"
        disabled={!id || !options.configured.meshy}
        onClick={() => submit({ id })}
      >
        <RefreshCw size={14} />
        Check task
      </button>
      {task && (
        <div className="studio-job">
          <strong>
            {task.status} · {task.progress}%
          </strong>
          <progress max={100} value={task.progress} />
          {task.notice && <p className="studio-warning">{task.notice}</p>}
          <p>
            Save this ID to resume after closing the studio. Closing does not
            stop a submitted job.
          </p>
          <code>{task.id}</code>
          {task.ready && (
            <button
              className="button full"
              onClick={() =>
                run("Opening sculpture", async () =>
                  load(await api.studioDownload(task.id, keep)),
                )
              }
            >
              Preview sculpture
            </button>
          )}
        </div>
      )}
    </section>
  );
}
