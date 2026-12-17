// The fixed pages of the website and what each says to search engines and social networks today. These are the built-in
// defaults: Admin → Website → SEO can override the title, description and share image of each one, and a blank field falls back
// to the text below. Generated from the original pages' metadata (home, solutions, industries, careers, contact, team, report,
// blog and the three hand-built solution pages).

export type RouteKey = 'home' | 'solutions' | 'industries' | 'careers' | 'contact' | 'team' | 'report' | 'blog' | 'image-annotation' | 'data-classification' | 'healthcare-life-sciences';
export type RouteSeo = {
  key: RouteKey; path: string; label: string; title: string; description: string;
  /** Sharing-card text that differs from the page title and description. */
  og?: { title?: string; description?: string; type?: 'website' | 'article' };
};

export const SEO_ROUTES: RouteSeo[] = [
  {
    "key": "home",
    "path": "/",
    "label": "Home",
    "title": "Diraflow — Home",
    "description": "Diraflow builds world-class training data for AI agents and LLMs — from agentic environments to red-teaming datasets. Trusted by leading AI teams.",
    "og": {
      "title": "Diraflow — Premium Training Data for AI",
      "description": "Expert-curated training data for AI agents, LLMs, and safety research.",
      "type": "website"
    }
  },
  {
    "key": "solutions",
    "path": "/solutions",
    "label": "Solutions (overview)",
    "title": "Solutions — Diraflow",
    "description": "Diraflow's full suite of AI training data solutions — from agentic environments and red-teaming to STEM data and RLHF preference datasets.",
    "og": {
      "title": "Solutions — Diraflow",
      "type": "website"
    }
  },
  {
    "key": "industries",
    "path": "/industries",
    "label": "Industries (overview)",
    "title": "Industries — Diraflow",
    "description": "Diraflow builds specialised AI training data for every industry — from healthcare and legal to finance, cybersecurity, and multilingual AI.",
    "og": {
      "title": "Industries — Diraflow",
      "description": "Domain-specific AI training data for every vertical — built by experts who actually work in your field.",
      "type": "website"
    }
  },
  {
    "key": "careers",
    "path": "/careers",
    "label": "Careers",
    "title": "Careers — Diraflow",
    "description": "Join Diraflow and help shape the future of AI training data. We're hiring researchers, engineers, and experts."
  },
  {
    "key": "contact",
    "path": "/contact",
    "label": "Contact",
    "title": "Contact Us — Diraflow",
    "description": "Get in touch with the Diraflow team. We're ready to scope your AI training data project and get started fast."
  },
  {
    "key": "team",
    "path": "/team",
    "label": "Team (Company)",
    "title": "Company — Diraflow",
    "description": "Meet the team behind Diraflow — building premium training data for frontier AI."
  },
  {
    "key": "report",
    "path": "/report",
    "label": "Speak Up",
    "title": "Speak Up — Diraflow",
    "description": "Diraflow's confidential whistleblowing and speak-up portal. Report concerns about ethics, safety, misconduct, or policy violations securely and anonymously."
  },
  {
    "key": "blog",
    "path": "/blog",
    "label": "Blog (overview)",
    "title": "Blog — AI Training Data Insights | Diraflow",
    "description": "Thinking on AI training data, agentic evaluation, RLHF, red-teaming, and the evolving landscape of human-AI collaboration from the Diraflow team.",
    "og": {
      "title": "Blog — Diraflow AI",
      "description": "Insights on AI training data, agentic evaluation, and the future of human-AI collaboration.",
      "type": "website"
    }
  },
  {
    "key": "image-annotation",
    "path": "/image-annotation",
    "label": "Image annotation",
    "title": "Image Annotation — Diraflow",
    "description": "Precision image annotation services for AI training — bounding boxes, segmentation, 3D cuboids, keypoints, and OCR with expert annotators.",
    "og": {
      "title": "Image Annotation — Diraflow",
      "type": "website"
    }
  },
  {
    "key": "data-classification",
    "path": "/data-classification",
    "label": "Data classification",
    "title": "Data Classification — Diraflow",
    "description": "Expert data classification services that organize raw and unstructured data into meaningful categories for AI and machine learning systems.",
    "og": {
      "title": "Data Classification — Diraflow",
      "type": "website"
    }
  },
  {
    "key": "healthcare-life-sciences",
    "path": "/healthcare-life-sciences",
    "label": "Healthcare & life sciences",
    "title": "Healthcare & Life Sciences — Diraflow",
    "description": "Diraflow AI supports healthcare and life sciences with high-quality, trusted training data for medical AI applications."
  }
];

export const SEO_ROUTE_KEYS = SEO_ROUTES.map(r => r.key) as RouteKey[];
export const routeByKey = (k: RouteKey): RouteSeo => SEO_ROUTES.find(r => r.key === k) as RouteSeo;
