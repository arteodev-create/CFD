import React from 'react';
import HelpCenterLayout from '@widgets/layout/HelpCenterLayout';

interface SimpleInfoPageProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  updatedAt?: string;
  keywords?: string;
  jsonLd?: object;
  sections: Array<{
    id: string;
    title: string;
    content: string | string[];
    items?: string[];
  }>;
}

const SimpleInfoPage: React.FC<SimpleInfoPageProps> = ({
  title,
  subtitle,
  eyebrow = 'Arteo guide',
  updatedAt,
  keywords,
  jsonLd,
  sections
}) => (
  <HelpCenterLayout
    pageTitle={title}
    metaDescription={subtitle}
    keywords={keywords}
    jsonLd={jsonLd}
    sections={sections.map(({ id, title: sectionTitle }) => ({ id, title: sectionTitle }))}
  >
    <header className="mb-14 border-b border-[#eff3f4] pb-12">
      <p className="mb-4 text-[12px] font-black uppercase tracking-[0.18em] text-[#536471]">
        {eyebrow}
      </p>
      <h1 className="mb-5 text-[40px] font-black leading-[1.02] tracking-normal text-[#0f1419] sm:text-[56px]">
        {title}
      </h1>
      <p className="max-w-[680px] text-[17px] font-semibold leading-8 text-[#536471]">
        {subtitle}
      </p>
      {updatedAt && (
        <p className="mt-6 text-[12px] font-bold uppercase tracking-[0.14em] text-[#71767b]">
          {updatedAt}
        </p>
      )}
    </header>

    <div className="divide-y divide-[#eff3f4] border-y border-[#eff3f4]">
      {sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          className="scroll-mt-24 py-8 first:pt-7 last:pb-7"
        >
          <h2 className="mb-3 text-[22px] font-black leading-tight tracking-normal text-[#0f1419]">
            {section.title}
          </h2>
          <div className="space-y-3">
            {(Array.isArray(section.content) ? section.content : [section.content]).map((paragraph, index) => (
              <p key={index} className="text-[15px] font-medium leading-7 text-[#536471]">
                {paragraph}
              </p>
            ))}
          </div>
          {section.items && section.items.length > 0 && (
            <ul className="mt-5 space-y-3">
              {section.items.map((item) => (
                <li key={item} className="flex gap-3 text-[14px] font-semibold leading-6 text-[#0f1419]">
                  <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#1d9bf0]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  </HelpCenterLayout>
);

export default SimpleInfoPage;
