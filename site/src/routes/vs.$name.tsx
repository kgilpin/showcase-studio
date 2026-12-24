import { createFileRoute, notFound } from "@tanstack/react-router";

import { Markup } from "../components/Markup";
import { PageIntro, SiteFooter, SiteHeader, TryIt } from "../components/Site";
import { COMPARE, VS, pageHead, type Receipt, type VsCard, type VsContent } from "../content";
import { plainText } from "../markup";

/* A "Showcase Studio vs. <them>" page, one per file in content/vs/, at
 * /vs/<file name>. The words are in the file, all but one block; this is the layout:
 *
 *   title, lede
 *   their price | our price         (and what each buys)
 *   why the prices differ           (paper from here down: text
 *                                    beside two receipts)
 *   the templates, and that they learn   (the same on every page, from
 *                                         content/compare.yaml)
 *   the table, one row per question
 *   choose us if | choose them if
 *   questions                       (also sent to search engines)
 *   when the facts were checked, and where
 *
 * A name with no file is the site's 404 page. */
export const Route = createFileRoute("/vs/$name")({
  loader: ({ params }) => {
    const page = VS[params.name];
    if (!page) throw notFound();
    return { name: params.name, page };
  },
  head: ({ loaderData }) =>
    loaderData
      ? {
          ...pageHead(`/vs/${loaderData.name}`, loaderData.page.head),
          scripts: [faqData(loaderData.page)],
        }
      : {},
  component: Vs,
});

/* The questions, for search engines, as on the FAQ page. */
function faqData(page: VsContent) {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: page.questions.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: plainText(a) },
    })),
  };
  return { type: "application/ld+json", children: JSON.stringify(data) };
}

function Vs() {
  const { page } = Route.useLoaderData();
  const { cards, why, table, choose } = page;
  const { learns } = COMPARE;
  return (
    <>
      <SiteHeader />

      <main>
        <PageIntro title={page.title}>
          <p className="lede">{page.lede}</p>
        </PageIntro>

        <section className="plans vs-cards" aria-label="The two side by side">
          <Card card={cards.them} />
          <Card card={cards.us} />
        </section>

        <section className="features vs">
          <div className="vs-why">
            <div>
              <h2>{why.title}</h2>
              {why.text.map((p) => (
                <p key={p}>
                  <Markup text={p} />
                </p>
              ))}
            </div>
            <div className="receipts">
              <ReceiptCard receipt={why.receipts.them} />
              <ReceiptCard receipt={why.receipts.us} ours />
            </div>
          </div>

          <div className="vs-why">
            <div>
              <h2>{learns.title}</h2>
              {learns.text.map((p) => (
                <p key={p}>
                  <Markup text={p} />
                </p>
              ))}
            </div>
            <ul className="vs-kinds">
              {learns.kinds.map(({ name, text }) => (
                <li key={name}>
                  <strong>{name}</strong>
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <h2>{table.title}</h2>
          <div className="vs-table-wrap">
            <table className="vs-table">
              <thead>
                <tr>
                  <td />
                  <th scope="col">{table.them}</th>
                  <th scope="col">
                    <mark>{table.us}</mark>
                  </th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td>
                      <Markup text={row.them} />
                    </td>
                    <td>
                      <Markup text={row.us} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="vs-choose">
            {(["us", "them"] as const).map((who) => (
              <div className={who === "us" ? "card featured" : "card"} key={who}>
                <h2>{choose[who].title}</h2>
                <ul className="checks">
                  {choose[who].items.map((item) => (
                    <li key={item}>
                      <Markup text={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="faq">
            <h2>{page.questions_title}</h2>
            {page.questions.map(({ q, a }) => (
              <article className="question" key={q}>
                <h3>{q}</h3>
                <p>
                  <Markup text={a} />
                </p>
              </article>
            ))}
          </div>

          <p className="small vs-checked">
            Facts about {page.name} were read from its own pages on {longDate(page.checked)}:{" "}
            {page.sources.map((url, i) => (
              <span key={url}>
                {i > 0 && ", "}
                <a href={url} rel="nofollow">
                  {url.replace(/^https:\/\/(www\.)?/, "")}
                </a>
              </span>
            ))}
            . Prices and plans change; check theirs before you decide.
          </p>
        </section>

        <TryIt />
      </main>

      <SiteFooter />
    </>
  );
}

/* One of the two prices at the top. Both prices carry the highlight, so
 * the difference is the first thing the eye compares. */
function Card({ card }: { card: VsCard }) {
  return (
    <div className="card plan vs-price">
      <h2>{card.name}</h2>
      <p className="price">
        <mark>{card.price}</mark> <small>{card.per}</small>
      </p>
      <p>
        <Markup text={card.buys} />
      </p>
      <div />
    </div>
  );
}

/* A till receipt: a title, one line per charge with dots between the
 * thing and its price, then the total. Ours tilts the other way and has
 * its total in the highlight. */
function ReceiptCard({ receipt, ours }: { receipt: Receipt; ours?: boolean }) {
  return (
    <figure className={ours ? "receipt ours" : "receipt"}>
      <figcaption>{receipt.title}</figcaption>
      <dl>
        {receipt.lines.map(([what, amount], i) => (
          <div key={i}>
            <dt>{what}</dt>
            <dd>{amount}</dd>
          </div>
        ))}
        <div className="total">
          <dt>{receipt.total[0]}</dt>
          <dd>{ours ? <mark>{receipt.total[1]}</mark> : receipt.total[1]}</dd>
        </div>
      </dl>
    </figure>
  );
}

/* 2026-12-13 as "December 13, 2026", the same wherever it's built. */
function longDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
