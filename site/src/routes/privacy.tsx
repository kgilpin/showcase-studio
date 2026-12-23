import { createFileRoute } from "@tanstack/react-router";

import { Markup } from "../components/Markup";
import { PageIntro, SiteFooter, SiteHeader } from "../components/Site";
import { PRIVACY, pageHead } from "../content";

/* What the studio sends and how long it's kept. The words are in
 * content/privacy.yaml, checked against docs/telemetry.md. Linked from the
 * footer, the Pricing page and the FAQ. */
export const Route = createFileRoute("/privacy")({
  head: () => pageHead("/privacy", PRIVACY.head),
  component: Privacy,
});

function Privacy() {
  return (
    <>
      <SiteHeader />

      <main>
        <PageIntro title={PRIVACY.title}>
          <p className="lede">{PRIVACY.lede}</p>
        </PageIntro>

        <section className="features faq privacy">
          {PRIVACY.sections.map(({ title, text, items, after }) => (
            <article className="question" key={title}>
              <h2>{title}</h2>
              {text?.map((line) => (
                <p key={line}>
                  <Markup text={line} />
                </p>
              ))}
              {items && (
                <ul>
                  {items.map((line) => (
                    <li key={line}>
                      <Markup text={line} />
                    </li>
                  ))}
                </ul>
              )}
              {after?.map((line) => (
                <p key={line}>
                  <Markup text={line} />
                </p>
              ))}
            </article>
          ))}

          <p className="privacy-updated">{PRIVACY.updated}</p>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
