import type { Metadata } from "next";
import { ButtonLink } from "@/components/Button";
import { Container, SectionLabel } from "@/components/Container";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbSchema } from "@/lib/schema";
import { pageMetadata } from "@/lib/metadata";
import { formatFrom } from "@/lib/pricing";
import { serviceCatalogue } from "@/lib/site";
import { landings } from "@/lib/landings";
import Link from "next/link";

export const metadata: Metadata = pageMetadata({
  title: "Websites, Online Booking and App Development",
  description:
    "Websites, online booking systems, web apps and mobile apps for UK garages, trades and small businesses. Fixed price agreed up front, no monthly fee.",
  path: "/services",
});

export default function ServicesPage() {
  return (
    <>
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Services", path: "/services" },
        ])}
      />
      <section className="surface-navy border-b-2 border-navy py-14">
        <Container>
          <SectionLabel>What I build</SectionLabel>
          <h1 className="mb-3 text-[clamp(2.9rem,6.6vw,5.75rem)] leading-[0.96] font-extrabold tracking-display text-navy-text">Websites, booking and apps</h1>
          <p className="mb-12 max-w-[640px] text-lg text-muted">
            From a first website to an app in the App Store. Not sure which
            you need? Describe your situation and I&apos;ll point you to the
            right one.
          </p>
        </Container>
      </section>

      <section className="py-14">
        <Container>

          <div className="grid gap-8">
            {serviceCatalogue.map((service) => (
              <article
                key={service.slug}
                id={service.slug}
                className="scroll-mt-24 border border-edge rounded-lg bg-surface p-8 transition duration-300 hover:border-edge-strong shadow-sm hover:shadow-md"
              >
                <div className="grid gap-8 md:grid-cols-[1.2fr_1fr]">
                  <div>
                    <h2 className="text-2xl font-semibold">{service.name}</h2>
                    <p className="mt-1 mb-3 text-sm font-bold text-amber-deep">
                      {"from" in service
                        ? `From ${formatFrom(service.from)}`
                        : "Fixed quote"}
                    </p>
                    <p className="mb-4 leading-relaxed text-muted">
                      {service.detail}
                    </p>
                    <ButtonLink href="/quote" variant="primary">
                      Get a quote
                    </ButtonLink>
                  </div>

                  <div>
                    <h3 className="mb-4 text-sm font-semibold tracking-widest text-amber-deep uppercase">
                      What&apos;s included
                    </h3>
                    <ul className="grid gap-3 text-sm">
                      {service.includes.map((item) => (
                        <li key={item} className="flex gap-3">
                          <span aria-hidden="true" className="text-amber-deep">
                            ✓
                          </span>
                          <span className="text-muted">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <section
            aria-labelledby="who-for"
            className="mt-16 border-t border-edge pt-12"
          >
            <h2 id="who-for" className="mb-2 text-4xl leading-none font-extrabold tracking-display text-navy-text">
              Looking for something specific?
            </h2>
            <p className="mb-8 text-muted">
              More detail on the situations I most often get called about.
            </p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
              {landings.map((landing) => (
                <Link
                  key={landing.slug}
                  href={`/for/${landing.slug}`}
                  className="group border border-edge rounded-lg bg-surface p-6 no-underline transition duration-300 hover:-translate-y-1 hover:border-edge-strong shadow-sm hover:shadow-md"
                >
                  <h3 className="mb-2 text-lg font-semibold text-ink">
                    {landing.heading}
                  </h3>
                  <p className="text-sm text-muted">{landing.audience}</p>
                  <span className="mt-4 inline-block text-sm font-semibold text-amber-deep">
                    Read more →
                  </span>
                </Link>
              ))}
            </div>
          </section>

          <div className="mt-12 border-t border-edge pt-12 text-center">
            <h2 className="mb-4 text-4xl leading-none font-extrabold tracking-display text-navy-text">
              Something else in mind?
            </h2>
            <p className="mx-auto mb-8 max-w-[520px] text-muted">
              If your project doesn&apos;t fit neatly into one of these, get in
              touch anyway and I&apos;ll work out what you need.
            </p>
            <ButtonLink href="/contact">Ask a question</ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
