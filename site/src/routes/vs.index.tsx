import { createFileRoute } from "@tanstack/react-router";

import { Markup } from "../components/Markup";
import { PageIntro, SiteFooter, SiteHeader, TryIt } from "../components/Site";
import { COMPARE, VS, pageHead } from "../content";

/* The list of comparison pages, at /vs: the footer's "Compare" link.
 * The words around the list are in content/compare.yaml; each entry is
 * the name and lede from its own file in content/vs/. */
export const Route = createFileRoute("/vs/")({
  head: () => pageHead("/vs", COMPARE.head),
  component: Compare,
});

function Compare() {
  return (
    <>
      <SiteHeader />

      <main>
        <PageIntro title={COMPARE.title}>
          <p className="lede">
            <Markup text={COMPARE.lede} />
          </p>
        </PageIntro>

        <section className="features vs-list">
          {Object.entries(VS).map(([name, page]) => (
            <article className="question" key={name}>
              <h2>
                <a href={`/vs/${name}`}>
                  {COMPARE.link} {page.name}
                </a>
              </h2>
              <p>
                <Markup text={page.lede} />
              </p>
            </article>
          ))}
        </section>

        <TryIt />
      </main>

      <SiteFooter />
    </>
  );
}
