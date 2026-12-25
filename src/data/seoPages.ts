export const SITE_URL = "https://dimensionstudio.name.ng";
export const SITE_NAME = "Dimension Studio";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.jpg`;
export const LAST_MODIFIED_DATE = "2026-12-24";

export type SeoTargetTab = "resizer" | "studio";
export type SeoTargetTool =
  | "kit"
  | "editor3d"
  | "cartoon"
  | "alphabet"
  | "passport"
  | "signature"
  | "pdf"
  | "blur"
  | "splitter"
  | "favicon"
  | "convert"
  | "contact"
  | "cutout";

export type SeoCategoryId =
  | "resize-optimize"
  | "documents-print"
  | "privacy-editing"
  | "social-web";

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export interface SeoFeatureItem {
  title: string;
  description: string;
}

export interface SeoPageDefinition {
  slug: string;
  path: string;
  shortName: string;
  navLabel: string;
  category: SeoCategoryId;
  categoryLabel: string;
  title: string;
  metaDescription: string;
  h1: string;
  intro: string;
  keywords: string[];
  applicationSubCategory: string;
  ctaLabel: string;
  targetTab: SeoTargetTab;
  targetTool?: SeoTargetTool;
  targetHint: string;
  howItWorks: string[];
  features: SeoFeatureItem[];
  useCases: string[];
  disclaimer?: string;
  faqs: SeoFaqItem[];
  relatedSlugs: string[];
}

export const HOMEPAGE_SEO = {
  title: "Dimension Studio – Free Online Image Resizer & Photo Tools",
  metaDescription:
    "Resize and compress images online, create passport photos, resize signatures, convert images to PDF, blur private details and split Instagram grids with Dimension Studio.",
  h1: "Resize, Compress & Prepare Images Online with Ease",
  intro:
    "Dimension Studio is your all-in-one online image and document preparation studio. Resize photos for social media, compress images to exact file sizes, create passport and visa photos, prepare signatures, convert images to PDF and protect private information — all in one place.",
  canonical: `${SITE_URL}/`,
  ogImage: DEFAULT_OG_IMAGE,
};

export const SEO_CATEGORIES: {
  id: SeoCategoryId;
  title: string;
  description: string;
}[] = [
  {
    id: "resize-optimize",
    title: "Resize, Compress & Convert",
    description:
      "Prepare images for social media, websites, and upload limits with exact pixel dimensions and modern formats.",
  },
  {
    id: "documents-print",
    title: "Passport Photos, Signatures & Print",
    description:
      "Format official ID sheets at 300 DPI, clean scanned signatures, compile PDFs, and deliver client proof sheets.",
  },
  {
    id: "privacy-editing",
    title: "Privacy Protection & Redaction",
    description:
      "Blur faces, pixelate sensitive numbers, and permanently flatten redacted pixels directly in your browser.",
  },
  {
    id: "social-web",
    title: "Social Grids & Website Icons",
    description:
      "Split panoramas into seamless Instagram carousels or 3×3 grids and generate complete favicon and PWA icon packs.",
  },
];

export const SEO_PAGES: SeoPageDefinition[] = [
  {
    slug: "image-resizer",
    path: "/image-resizer",
    shortName: "Image Resizer",
    navLabel: "Online Image Resizer",
    category: "resize-optimize",
    categoryLabel: "Resize, Compress & Convert",
    title: "Free Online Image Resizer – Resize Photos for Any Platform | Dimension Studio",
    metaDescription:
      "Resize images online for Instagram, Facebook, LinkedIn, Pinterest, websites and print. Choose custom dimensions, crop photos and export multiple sizes.",
    h1: "Free Online Image Resizer – Resize Images for Any Purpose",
    intro:
      "Upload one photo or multiple source files and generate pixel-accurate versions for social media, OpenGraph cards, websites, print frames, and custom dimensions in a single browser-based workspace.",
    keywords: [
      "online image resizer",
      "resize image online free",
      "bulk image resizer",
      "resize photos for social media",
      "custom image dimensions",
      "multiple image sizes",
    ],
    applicationSubCategory: "ImageResizer",
    ctaLabel: "Use This Free Tool",
    targetTab: "resizer",
    targetHint: "Opens the Auto Resizer workspace with social, web, print, and custom targets.",
    howItWorks: [
      "Upload a JPG, PNG, WebP, or HEIC/HEIF image from your computer or phone — images stay in your browser for resizing.",
      "Enable the preset dimensions you need for Instagram, X/LinkedIn, Pinterest, web banners, OpenGraph cards, print sizes, or add custom width and height targets.",
      "Adjust the focal point so faces, products, or key subjects stay properly framed across both wide and vertical aspect ratios.",
      "Select your preferred fit mode (smart crop, contain matte, or stretch) and output format (WebP, JPEG, or PNG), then download individual files or export a ZIP bundle.",
    ],
    features: [
      {
        title: "Multiple Presets in One Pass",
        description:
          "Generate square, 4:5 portrait, 9:16 story, 16:9 widescreen, OpenGraph, and print sizes simultaneously from the same source photo.",
      },
      {
        title: "Focal-Point Cropping",
        description:
          "Click directly on the preview to set where each crop centers, preventing cut-off heads or off-center products on vertical and landscape outputs.",
      },
      {
        title: "Custom Pixel Dimensions",
        description:
          "Add exact width-by-height targets for CMS thumbnails, marketplace listings, ads, or internal design specs with instant live previews.",
      },
      {
        title: "Batch ZIP Downloads",
        description:
          "Export every enabled target size for a single image — or process multiple source images — packaged cleanly inside one ZIP download.",
      },
      {
        title: "HEIC Auto-Conversion",
        description:
          "Drop iPhone HEIC/HEIF photos directly into the workspace and convert them cleanly before resizing for web and desktop workflows.",
      },
      {
        title: "Privacy-First Browser Processing",
        description:
          "Resizing and encoding happen locally on your device using HTML5 Canvas. Images are only uploaded if you explicitly choose to create a hosted link.",
      },
    ],
    useCases: [
      "Social media managers adapting one campaign photo for Instagram Square (1080×1080), Portrait (1080×1350), Story (1080×1920), and LinkedIn feeds.",
      "Website editors generating matching hero banners, editorial 4:3 thumbnails, and 1200×630 OpenGraph share cards.",
      "E-commerce sellers resizing product photography to consistent marketplace dimensions without opening heavy desktop software.",
      "Print designers preparing 300 DPI 4×6, 5×7, 8×10, and 11×14 frame sizes alongside web previews.",
    ],
    faqs: [
      {
        question: "Does Dimension Studio upload my photos to a server to resize them?",
        answer:
          "No. Standard image resizing, cropping, format conversion, and ZIP downloads happen locally inside your web browser. An image is only sent to storage if you explicitly click to generate a hosted shareable link.",
      },
      {
        question: "Can I resize one photo into multiple sizes at the same time?",
        answer:
          "Yes. Toggle on as many social, web, print, icon, or custom dimension presets as you need, and Dimension Studio renders all of them live so you can download individually or as a single ZIP archive.",
      },
      {
        question: "Which image formats are supported?",
        answer:
          "You can import JPG, PNG, WebP, and HEIC/HEIF images (automatically decoded in the browser) and export your resized files as WebP, JPEG, or PNG.",
      },
      {
        question: "How do I avoid cutting off important parts of my photo when cropping?",
        answer:
          "Use the focal-point picker to place the center of interest on your subject, or switch the fit mode from Smart Crop (cover) to Contain so the entire image remains visible on a clean white, black, transparent, or blurred backdrop.",
      },
    ],
    relatedSlugs: ["image-compressor", "image-converter", "instagram-grid-splitter"],
  },
  {
    slug: "passport-photo-maker",
    path: "/passport-photo-maker",
    shortName: "Passport Photo Maker",
    navLabel: "Passport & Visa Photo Maker",
    category: "documents-print",
    categoryLabel: "Passport Photos, Signatures & Print",
    title: "Passport Photo Maker – 300 DPI Passport & Visa Photos | Dimension Studio",
    metaDescription:
      "Create passport and visa photos online. Prepare US 2x2, UK and Schengen 35x45mm, Canada 50x70mm and printable 300 DPI photo sheets.",
    h1: "Online Passport and Visa Photo Maker",
    intro:
      "Format portraits into standard passport and visa dimensions and arrange multiple copies onto printable 300 DPI lab sheets (4×6, 5×7, or A4) right in your browser.",
    keywords: [
      "passport photo maker",
      "passport photo maker 300 DPI",
      "visa photo maker online",
      "35x45mm passport photo",
      "US 2x2 passport photo",
      "Canada 50x70mm visa photo",
      "printable passport photo sheet",
    ],
    applicationSubCategory: "PassportPhotoMaker",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "passport",
    targetHint: "Opens the Passport & ID Photo Print Sheet Maker inside Studio Lab.",
    howItWorks: [
      "Upload a well-lit front-facing portrait photo taken against a plain, neutral background.",
      "Choose your target passport or visa size preset, such as US 2×2 in (51×51 mm), UK / EU / Schengen 35×45 mm, Standard 35×35 mm, or Canada 50×70 mm.",
      "Select a printable paper layout — 4×6 in, 5×7 in, or A4 at 300 DPI — and position your portrait cleanly with crop and guide controls.",
      "Download the high-resolution printable sheet and print at 100% scale (actual size, do not scale to fit) on matte or glossy photo paper.",
    ],
    features: [
      {
        title: "Common International Sizes",
        description:
          "Includes built-in presets for US 2×2 in (600×600 px), UK / EU / Schengen 35×45 mm (413×531 px), Square Visa 35×35 mm, and Canada 50×70 mm (591×827 px).",
      },
      {
        title: "300 DPI Printable Lab Sheets",
        description:
          "Tiles multiple identical photos onto exact 4×6 in (1800×1200 px), 5×7 in (2100×1500 px), or A4 (2480×3508 px) print sheets for economical photo printing.",
      },
      {
        title: "Precision Framing & Guides",
        description:
          "Interactive crop positioning helps align head height and shoulders neatly within the target frame before generating the final sheet.",
      },
      {
        title: "Built-In Backdrop Cleanup",
        description:
          "Combine with the Studio Lab backdrop cleanup tool when you need to lighten an off-white wall toward a clean, uniform studio background.",
      },
      {
        title: "Private Local Processing",
        description:
          "Identity photos remain on your own device during cropping, sheet generation, and export — they are not uploaded to external servers.",
      },
    ],
    useCases: [
      "Families preparing multiple ID photos on a single 4×6 print sheet for local photo-lab or home printer output.",
      "Travelers sizing portraits for passport renewals, visa applications, student IDs, and work permits.",
      "Photographers and print shops generating ready-to-cut 300 DPI layouts on 5×7 or A4 photo paper.",
    ],
    disclaimer:
      "Important: Dimension Studio helps format and tile photos to common physical dimensions, but does not guarantee official approval by any embassy, passport office, or government agency. Requirements for head size, expression, glasses, background color, and paper type vary and can change — always verify the latest official specifications before submitting your photos.",
    faqs: [
      {
        question: "What print resolution does the passport sheet use?",
        answer:
          "All paper layouts are exported at 300 DPI pixel dimensions: 1800×1200 px for 4×6 in, 2100×1500 px for 5×7 in, and 2480×3508 px for A4.",
      },
      {
        question: "Are photos created here guaranteed to be accepted by embassies?",
        answer:
          "No. While presets follow common dimensions (US 2×2 in, 35×45 mm, 35×35 mm, Canada 50×70 mm), every issuing authority enforces its own rules for lighting, facial expression, background tone, recency, and printing. Always check current official guidance before submitting.",
      },
      {
        question: "How should I print the downloaded passport sheet?",
        answer:
          "Print the sheet on appropriate photo paper at 100% scale (Actual Size) with borderless or 'do not shrink to fit' enabled so the printed dimensions stay accurate when trimmed.",
      },
    ],
    relatedSlugs: ["signature-resizer", "image-to-pdf", "image-resizer"],
  },
  {
    slug: "signature-resizer",
    path: "/signature-resizer",
    shortName: "Signature Resizer",
    navLabel: "Signature Cleaner & KB Resizer",
    category: "documents-print",
    categoryLabel: "Passport Photos, Signatures & Print",
    title: "Resize Signature to 20KB, 50KB or 100KB Online | Dimension Studio",
    metaDescription:
      "Clean signature images, remove paper shadows, create transparent PNG signatures and resize signature files to 20KB, 50KB or other required limits.",
    h1: "Online Signature Cleaner and Exact KB Resizer",
    intro:
      "Turn a phone photo of a handwritten signature on paper into a crisp, high-contrast digital signature — export as a transparent PNG for PDFs or a clean white-background JPG compressed toward your required KB limit.",
    keywords: [
      "resize signature to 20KB",
      "resize signature to 50KB",
      "signature resizer online",
      "signature background remover",
      "transparent signature PNG",
      "clean scanned signature",
      "signature image compressor",
    ],
    applicationSubCategory: "SignatureResizer",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "signature",
    targetHint: "Opens the Signature Cleaner & Exact-KB Resizer inside Studio Lab.",
    howItWorks: [
      "Sign on plain unlined white paper with a dark pen and upload a photo or scan of the signature.",
      "Adjust the threshold and ink controls to strip gray paper shadows, camera tints, and background noise while keeping pen strokes sharp.",
      "Choose between a transparent PNG background (for placing on contracts and PDFs) or a clean pure-white JPG background (for exam, job, and visa portals).",
      "Set optional target dimensions and a maximum KB limit, inspect the live reported output file size, and download your cleaned signature.",
    ],
    features: [
      {
        title: "Shadow & Paper Background Removal",
        description:
          "Converts dim, yellowed, or shadowed phone photos into crisp high-contrast ink on pure white or transparent backgrounds.",
      },
      {
        title: "Transparent PNG & White JPG Export",
        description:
          "Switch between alpha-channel PNG for signing digital documents and compact JPEG files required by web upload forms.",
      },
      {
        title: "Target File-Size Compression",
        description:
          "Use exact-KB controls to compress toward common limits such as 20 KB, 50 KB, or 100 KB and check the resulting byte size before downloading.",
      },
      {
        title: "Local Browser Processing",
        description:
          "Your signature is processed directly inside your browser so sensitive personal signatures are never uploaded to third-party servers.",
      },
    ],
    useCases: [
      "Applicants preparing clean signature JPGs for university admissions, exam portals, government forms, and visa uploads.",
      "Freelancers and small business owners creating transparent PNG signatures to overlay on invoices, agreements, and PDF letters.",
      "Remote teams digitizing handwritten signatures quickly without a flatbed scanner or paid PDF editor.",
    ],
    disclaimer:
      "Note: Output size depends on canvas dimensions, stroke density, and format. Transparent PNGs can be larger than JPEGs. Always inspect the displayed exported file size and portal pixel rules before uploading.",
    faqs: [
      {
        question: "How do I resize a signature closer to 20 KB or 50 KB?",
        answer:
          "Export as JPG with a white background, set the target pixel dimensions to match the form's requirement, and enter your KB limit in the Signature Cleaner. Dimension Studio iteratively lowers JPEG quality and shows the actual resulting file size before download.",
      },
      {
        question: "When should I use transparent PNG instead of JPG?",
        answer:
          "Use transparent PNG when placing your signature onto PDF documents, Word files, or digital letters so no white box covers the document lines. Use JPG when an upload portal specifically requires a white background and a small KB file size.",
      },
      {
        question: "Is my signature kept private?",
        answer:
          "Yes. Background cleanup, contrast adjustment, resizing, and downloads run locally in your browser without storing your signature on our servers.",
      },
    ],
    relatedSlugs: ["passport-photo-maker", "image-to-pdf", "image-compressor"],
  },
  {
    slug: "image-to-pdf",
    path: "/image-to-pdf",
    shortName: "Image to PDF",
    navLabel: "Image to PDF Converter",
    category: "documents-print",
    categoryLabel: "Passport Photos, Signatures & Print",
    title: "Convert Images to PDF Online – Merge Photos into PDF | Dimension Studio",
    metaDescription:
      "Combine JPG, PNG and other supported images into a PDF online. Arrange pages, choose paper size, margins, orientation and quality.",
    h1: "Convert Images to PDF Online",
    intro:
      "Merge multiple photos, scanned receipts, ID pages, or resized graphics into a single organized PDF document directly in your browser — complete with page reordering, paper sizes, margins, and orientation controls.",
    keywords: [
      "image to PDF converter",
      "JPG to PDF online",
      "merge photos into PDF",
      "combine images into one PDF",
      "photo to PDF converter",
      "multiple images to PDF",
    ],
    applicationSubCategory: "ImageToPdfConverter",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "pdf",
    targetHint: "Opens the Multi-Photo Image to PDF builder inside Studio Lab.",
    howItWorks: [
      "Add one or multiple JPG, PNG, WebP, or HEIC images — or send cleaned outputs directly from other Studio Lab tools into your PDF queue.",
      "Reorder pages into the exact sequence you want using the queue controls, and remove any unwanted images.",
      "Pick your page size (A4 or US Letter), orientation (portrait or landscape), page margins, and image quality.",
      "Export your combined PDF document immediately from the browser with no watermarks added.",
    ],
    features: [
      {
        title: "Multi-Image Page Queue",
        description:
          "Combine several photos or scans into one neatly ordered PDF instead of emailing separate image attachments.",
      },
      {
        title: "Paper Size, Margin & Orientation Controls",
        description:
          "Switch cleanly between A4 and Letter layouts, adjust whitespace margins, and choose portrait or landscape orientation.",
      },
      {
        title: "Chain Directly From Other Studio Tools",
        description:
          "Send outputs from the 3D Photo Editor, Cartoonizer, Signature Cleaner, or Passport Lab straight into the PDF builder.",
      },
      {
        title: "No Added Watermarks",
        description:
          "Exports clean documents suitable for job applications, receipts, school submissions, and client packets.",
      },
    ],
    useCases: [
      "Combining front and back photos of ID cards or certificates into one required PDF upload.",
      "Compiling multi-page expense receipts, invoices, or handwritten notes photographed on a phone.",
      "Building lightweight PDF portfolios or visual proof sheets to send via email or messaging apps.",
    ],
    faqs: [
      {
        question: "Can I arrange the order of photos before creating the PDF?",
        answer:
          "Yes. After adding your images, reorder items up or down in the queue so every page appears in the exact sequence you need.",
      },
      {
        question: "Can I combine JPG, PNG, and WebP photos in the same PDF?",
        answer:
          "Yes. Mixed formats can be placed in one queue and exported together into a single unified PDF document.",
      },
      {
        question: "Does the PDF converter add a watermark?",
        answer:
          "No. Dimension Studio exports clean PDF files without branding watermarks.",
      },
    ],
    relatedSlugs: ["passport-photo-maker", "signature-resizer", "blur-image"],
  },
  {
    slug: "image-compressor",
    path: "/image-compressor",
    shortName: "Image Compressor",
    navLabel: "Online Image Compressor",
    category: "resize-optimize",
    categoryLabel: "Resize, Compress & Convert",
    title: "Free Online Image Compressor – Reduce Image File Size | Dimension Studio",
    metaDescription:
      "Compress JPG, PNG and WebP images online. Reduce image file sizes, adjust quality and prepare photos for websites, applications and sharing.",
    h1: "Compress Images Online Without Unnecessary Quality Loss",
    intro:
      "Shrink heavy camera photos and screenshots down to fast-loading WebP or JPEG files by combining dimension control, format selection, and adjustable compression quality — with live file-size readouts before you download.",
    keywords: [
      "image compressor online",
      "compress image to 50KB",
      "compress image to 100KB",
      "reduce image file size",
      "JPG compressor",
      "PNG compressor",
      "WebP compressor",
    ],
    applicationSubCategory: "ImageCompressor",
    ctaLabel: "Use This Free Tool",
    targetTab: "resizer",
    targetHint: "Opens the Auto Resizer & compression workspace with live byte-size feedback.",
    howItWorks: [
      "Upload your JPG, PNG, WebP, or HEIC/HEIF image into the workspace.",
      "Choose an output format — WebP or JPEG typically reduces file size far more than PNG for photographs.",
      "Select appropriate pixel dimensions and adjust the compression quality slider while watching the real-time KB/MB readout.",
      "Download your optimized image once the visual quality and file size match your website or form requirement.",
    ],
    features: [
      {
        title: "Real-Time Byte Size Preview",
        description:
          "See the exact output file size in KB or MB for every target card before downloading, avoiding trial-and-error re-uploads.",
      },
      {
        title: "WebP, JPEG & PNG Support",
        description:
          "Convert oversized PNG screenshots or camera JPEGs into compact WebP or tuned JPEG files tailored for modern web delivery.",
      },
      {
        title: "Exact-KB Targeting for Forms",
        description:
          "For strict application forms or signatures that enforce a KB ceiling (like 20 KB, 50 KB, or 100 KB), use the paired Signature & Exact-KB tool inside Studio Lab.",
      },
      {
        title: "Metadata Stripping via Canvas Export",
        description:
          "Re-encoding images through HTML5 Canvas removes unnecessary embedded camera metadata while lowering total file weight.",
      },
    ],
    useCases: [
      "Web developers improving page load speed and Core Web Vitals by replacing multi-megabyte photos with sized WebP assets.",
      "Job seekers and students compressing passport photos, scans, and attachments to meet strict upload size limits.",
      "Bloggers and store owners shrinking hero images and product galleries before publishing to a CMS.",
    ],
    faqs: [
      {
        question: "Which format gives the smallest file size for photographs?",
        answer:
          "WebP usually delivers the smallest file size at similar visual quality for web publishing. If a portal specifically asks for JPG/JPEG, switching to JPEG with tuned quality and smaller pixel dimensions will also drastically reduce file weight.",
      },
      {
        question: "Why is my PNG still large after resizing?",
        answer:
          "PNG uses lossless compression, which is ideal for sharp text, logos, and transparency — but produces large files for photographs. Convert photographic PNGs to WebP or JPEG for much smaller sizes.",
      },
      {
        question: "Does reducing pixel dimensions also reduce KB size?",
        answer:
          "Yes. Resizing a 4000×3000 px photo down to the exact size your website or form displays (for example 1200×900 px) cuts file size dramatically before compression even begins.",
      },
    ],
    relatedSlugs: ["image-resizer", "image-converter", "signature-resizer"],
  },
  {
    slug: "blur-image",
    path: "/blur-image",
    shortName: "Privacy Blur & Redact",
    navLabel: "Blur Faces & Redact Photos",
    category: "privacy-editing",
    categoryLabel: "Privacy Protection & Redaction",
    title: "Blur Faces and Redact Private Information in Photos | Dimension Studio",
    metaDescription:
      "Blur faces, pixelate sensitive details and permanently redact private information in images before sharing or publishing.",
    h1: "Blur Faces and Protect Private Information in Images",
    intro:
      "Hide faces, license plates, email addresses, ID numbers, and home addresses before posting screenshots or photos online. Apply blur, pixelate, or solid blackout boxes that are permanently flattened into the exported image.",
    keywords: [
      "blur face in photo online",
      "blur image online",
      "redact image online",
      "hide sensitive information in photos",
      "pixelate faces",
      "blur number plate",
      "remove private details from image",
    ],
    applicationSubCategory: "PrivacyRedactionTool",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "blur",
    targetHint: "Opens the Privacy Blur & Redact canvas inside Studio Lab.",
    howItWorks: [
      "Upload the screenshot, document photo, or street image you need to anonymize.",
      "Choose your redaction style — smooth Blur, mosaic Pixelate, or solid Blackout bar — and adjust intensity if needed.",
      "Drag directly across faces, license plates, names, phone numbers, QR codes, or sensitive fields to add redaction regions.",
      "Export a brand-new flattened image where the underlying pixels in redacted regions are permanently replaced.",
    ],
    features: [
      {
        title: "Three Redaction Styles",
        description:
          "Use Gaussian-style blur for faces and backgrounds, pixelation for objects or logos, and solid blackout bars for high-sensitivity text or ID numbers.",
      },
      {
        title: "Permanent Flattened Export",
        description:
          "Exports standard raster pixels with no reversible layers or hidden metadata, ensuring redacted text cannot be uncovered by toggling layers.",
      },
      {
        title: "Undo & Multi-Region Editing",
        description:
          "Cover multiple areas across a single screenshot or photo and undo individual regions before exporting your final file.",
      },
      {
        title: "Browser-Local Privacy",
        description:
          "Unredacted source images stay inside your browser — you never have to upload private documents to a remote server just to black out sensitive lines.",
      },
    ],
    useCases: [
      "Journalists, educators, and parents obscuring faces or license plates before sharing photos publicly.",
      "Support teams hiding emails, order tokens, API keys, and phone numbers in bug-report screenshots.",
      "Individuals redacting account numbers or addresses before sharing receipts or verification copies.",
    ],
    disclaimer:
      "Security tip: For sensitive text such as passwords, ID numbers, or bank details, prefer solid Blackout rather than light blur so characters cannot be inferred from shape or context.",
    faqs: [
      {
        question: "Can someone reverse the blur or blackout after I download the image?",
        answer:
          "Dimension Studio exports a flattened raster image where redacted areas are baked directly into the final pixels with no hidden original layer. For critical text, solid Blackout is recommended because light blur can sometimes leave faint shapes.",
      },
      {
        question: "Are my unredacted photos uploaded anywhere?",
        answer:
          "No. The Privacy Blur & Redact tool runs locally in your browser using HTML5 Canvas, so the original unredacted image stays on your device.",
      },
      {
        question: "What should I use for faces vs. private numbers?",
        answer:
          "Blur or Pixelate works well for anonymizing faces and vehicle plates cleanly. Solid Blackout is best for names, home addresses, bank details, API keys, and document numbers.",
      },
    ],
    relatedSlugs: ["image-to-pdf", "signature-resizer", "image-resizer"],
  },
  {
    slug: "instagram-grid-splitter",
    path: "/instagram-grid-splitter",
    shortName: "Instagram Grid Splitter",
    navLabel: "Instagram 3×3 Grid Splitter",
    category: "social-web",
    categoryLabel: "Social Grids & Website Icons",
    title: "Instagram Grid Splitter – Split Photos into 3x3 Grids | Dimension Studio",
    metaDescription:
      "Split large images into Instagram carousel slides and 2x2, 3x2 or 3x3 profile grids. Download numbered image files.",
    h1: "Instagram Carousel and 3x3 Grid Splitter",
    intro:
      "Slice wide panoramas into seamless swipeable Instagram carousels or divide posters and banners into clean 2×2, 3×2, or 3×3 profile grids with numbered downloads ready to post in exact order.",
    keywords: [
      "Instagram grid splitter",
      "Instagram 3x3 grid maker",
      "split image into 9 squares",
      "Instagram carousel splitter",
      "split panorama into Instagram slides",
      "Instagram photo grid maker",
    ],
    applicationSubCategory: "SocialMediaImageSplitter",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "splitter",
    targetHint: "Opens the Instagram Carousel & 3×3 Grid Splitter inside Studio Lab.",
    howItWorks: [
      "Upload a high-resolution panorama, collage, poster, or banner image.",
      "Choose a seamless carousel strip (multiple side-by-side slides) or a multi-row profile grid preset (such as 2×2, 3×2, or 3×3).",
      "Preview the cut lines over your image to verify key subjects and headlines aren't sliced awkwardly across slide seams.",
      "Download all tiles packaged neatly in a numbered ZIP archive so posting in order is straightforward.",
    ],
    features: [
      {
        title: "Seamless Carousel Slicing",
        description:
          "Cut wide images into aligned sequential slides that connect smoothly edge-to-edge as viewers swipe through your carousel.",
      },
      {
        title: "2×2, 3×2 & 3×3 Profile Grids",
        description:
          "Split campaign announcements, artwork, and photography into clean tiled grids tailored for your Instagram profile layout.",
      },
      {
        title: "Numbered ZIP Export",
        description:
          "Every slice is clearly numbered and bundled into one ZIP download so you never lose track of tile order when uploading.",
      },
      {
        title: "Consistent Edge-to-Edge Sizing",
        description:
          "Every generated tile matches exact pixel boundaries with no accidental gaps, borders, or mismatched compression.",
      },
    ],
    useCases: [
      "Creators turning wide travel panoramas into swipeable multi-slide Instagram storytelling carousels.",
      "Brands and musicians launching albums, events, or product drops across a 3×3 profile grid.",
      "Designers breaking wide infographics into readable slide-by-slide social posts.",
    ],
    faqs: [
      {
        question: "What order should I post a 3×3 grid on Instagram?",
        answer:
          "Because Instagram displays your newest post at the top-left of your profile, upload the bottom-right tile first and work backwards toward the top-left tile so the finished grid aligns properly.",
      },
      {
        question: "Does the splitter reduce image resolution?",
        answer:
          "Slices are cut directly from your original image canvas. Using a high-resolution source image (at least 1080 px wide per column) keeps each tile sharp after uploading.",
      },
      {
        question: "Are the split images downloaded one by one or together?",
        answer:
          "You can export all numbered slices bundled cleanly together inside a single ZIP file.",
      },
    ],
    relatedSlugs: ["image-resizer", "favicon-generator", "image-converter"],
  },
  {
    slug: "favicon-generator",
    path: "/favicon-generator",
    shortName: "Favicon Generator",
    navLabel: "Favicon & PWA Icon Generator",
    category: "social-web",
    categoryLabel: "Social Grids & Website Icons",
    title: "Favicon Generator – Create ICO, Apple and PWA Icons | Dimension Studio",
    metaDescription:
      "Generate website favicons, favicon.ico, Apple touch icons, PWA icons, webmanifest files and HTML installation tags from one image.",
    h1: "Free Online Favicon and Web App Icon Generator",
    intro:
      "Upload one square logo or emblem and instantly produce a complete website icon kit — multi-size favicon.ico, PNG favicons, Apple Touch Icon, PWA 192×192 and 512×512 icons, site.webmanifest, and copy-ready HTML link tags.",
    keywords: [
      "favicon generator",
      "favicon.ico generator",
      "website icon generator",
      "PWA icon generator",
      "Apple touch icon generator",
      "webmanifest generator",
    ],
    applicationSubCategory: "FaviconGenerator",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "favicon",
    targetHint: "Opens the Favicon & Web App Icon Pack Generator inside Studio Lab.",
    howItWorks: [
      "Upload a crisp square logo or mark (a transparent PNG at 512×512 px or larger works best).",
      "Preview how your icon renders across small browser tab sizes, Apple home-screen tiles, and PWA icons.",
      "Configure app name, theme color, or background padding if desired.",
      "Download the complete ZIP pack and paste the provided HTML <link> tags into your site's <head>.",
    ],
    features: [
      {
        title: "Real Multi-Size favicon.ico",
        description:
          "Packages crisp browser tab icons into a standard favicon.ico file compatible with desktop browsers and bookmarks.",
      },
      {
        title: "Apple Touch & PWA Icons",
        description:
          "Generates apple-touch-icon.png (180×180) alongside standard 192×192 and 512×512 Progressive Web App manifest icons.",
      },
      {
        title: "Ready-to-Use site.webmanifest",
        description:
          "Includes a properly formatted webmanifest file wired to the generated icon paths so your app is ready for install prompts.",
      },
      {
        title: "Copy-Ready HTML Head Snippet",
        description:
          "Provides the exact <link> and <meta> tags to paste straight into index.html, Next.js layout metadata, or any CMS.",
      },
    ],
    useCases: [
      "Web developers launching a new SaaS app, portfolio, or marketing site needing every required browser and mobile icon in one export.",
      "Store owners updating a brand logo across desktop browser tabs, iOS home screens, and Android install banners.",
      "Indie builders setting up Progressive Web Apps with complete 192×192 and 512×512 icon assets.",
    ],
    faqs: [
      {
        question: "What size logo should I upload to generate sharp favicons?",
        answer:
          "A square PNG or high-res image at 512×512 px (or 1024×1024 px) produces the sharpest downscaled icons for browser tabs, iOS touch icons, and PWA manifests.",
      },
      {
        question: "Where do I put the downloaded favicon files?",
        answer:
          "Copy the extracted files into your site's public/ (or web root) directory, then paste the provided HTML <link> tags inside the <head> section of your HTML template.",
      },
      {
        question: "Does the pack include a webmanifest file for PWAs?",
        answer:
          "Yes. The exported ZIP includes site.webmanifest alongside 192×192 and 512×512 PNG icons so browsers recognize your app icon metadata.",
      },
    ],
    relatedSlugs: ["image-resizer", "image-converter", "instagram-grid-splitter"],
  },
  {
    slug: "image-converter",
    path: "/image-converter",
    shortName: "Image Converter",
    navLabel: "HEIC, WebP & JPG Converter",
    category: "resize-optimize",
    categoryLabel: "Resize, Compress & Convert",
    title: "Convert Images Online – HEIC, WebP, PNG and JPG Converter | Dimension Studio",
    metaDescription:
      "Convert supported image formats online, including HEIC, HEIF, AVIF, WebP, PNG and JPG. Prepare images for websites, applications and sharing.",
    h1: "Online Image Format Converter",
    intro:
      "Quickly convert iPhone HEIC/HEIF photos, modern WebP or browser-supported AVIF images, PNGs, and JPEGs right inside your browser — plus rotate, flip, crop circle avatars, and apply quick lighting polish before downloading.",
    keywords: [
      "HEIC to JPG converter",
      "WebP to PNG converter",
      "PNG to JPG converter",
      "JPG to PNG converter",
      "AVIF converter",
      "convert image format online",
    ],
    applicationSubCategory: "ImageFormatConverter",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "convert",
    targetHint: "Opens Format Converter & Quick Polish inside Studio Lab.",
    howItWorks: [
      "Upload a supported image — JPG, PNG, WebP, HEIC/HEIF, or any format your browser can decode natively (such as AVIF).",
      "Apply optional quick fixes: rotate 90°, flip horizontally or vertically, crop as a circular avatar, or nudge brightness and contrast.",
      "Select your target export format (WebP, JPEG, or PNG) and compression quality.",
      "Download the converted file instantly from your browser.",
    ],
    features: [
      {
        title: "HEIC & HEIF Decoding",
        description:
          "Open Apple iPhone HEIC/HEIF photos directly in your browser and save them as universally compatible JPEG, PNG, or WebP files.",
      },
      {
        title: "WebP, PNG & JPEG Output",
        description:
          "Switch seamlessly between modern lightweight WebP for web delivery, lossless PNG for graphics and transparency, and universal JPEG for forms.",
      },
      {
        title: "Quick Rotate, Flip & Enhance",
        description:
          "Fix sideways smartphone photos, mirror selfies, adjust brightness/contrast, and create clean circular avatars without opening another editor.",
      },
      {
        title: "Browser-Local Processing",
        description:
          "Supported format decoding and re-encoding happen locally on your device for speed and privacy.",
      },
    ],
    useCases: [
      "Converting iPhone HEIC photos to JPG so Windows apps, portals, and legacy websites accept them.",
      "Turning WebP images saved from the web into PNG or JPG files for presentations and print documents.",
      "Converting heavy PNG graphics to compact WebP for faster website loading.",
    ],
    disclaimer:
      "Note: Input support for formats like AVIF depends on your browser's native decoder. Export formats supported by the converter are WebP, JPEG, and PNG.",
    faqs: [
      {
        question: "Can I convert iPhone HEIC photos to JPG on Windows or Android?",
        answer:
          "Yes. Dimension Studio includes built-in browser HEIC/HEIF decoding so you can convert iPhone photos to JPG, PNG, or WebP without installing desktop codecs.",
      },
      {
        question: "What is the difference between WebP, PNG, and JPG?",
        answer:
          "JPEG is universally accepted and ideal for photos. PNG preserves transparency and razor-sharp text/UI edges. WebP offers smaller file sizes than both for most modern websites.",
      },
      {
        question: "Can I rotate a sideways photo while converting it?",
        answer:
          "Yes. The Format Converter & Quick Polish tool includes one-click rotate, flip, avatar crop, and basic lighting adjustments in the same step.",
      },
    ],
    relatedSlugs: ["image-compressor", "image-resizer", "favicon-generator"],
  },
  {
    slug: "photo-proof-sheet-maker",
    path: "/photo-proof-sheet-maker",
    shortName: "Photo Proof Sheet",
    navLabel: "Photo Proof Sheet Maker",
    category: "documents-print",
    categoryLabel: "Passport Photos, Signatures & Print",
    title: "Photo Proof Sheet Maker – Create Client Contact Sheets | Dimension Studio",
    metaDescription:
      "Create numbered photo proof sheets for photographers and clients. Organize images into professional contact sheets with optional watermarks.",
    h1: "Online Photo Proof Sheet Maker for Photographers",
    intro:
      "Arrange shoots into clean, numbered contact proof sheets with optional corner or tiled watermarks so clients can review frames, pick favorites by number, and approve edits cleanly.",
    keywords: [
      "photo proof sheet maker",
      "photographer contact sheet",
      "image contact sheet generator",
      "client photo proof sheet",
      "numbered photo contact sheet",
    ],
    applicationSubCategory: "ContactSheetGenerator",
    ctaLabel: "Use This Free Tool",
    targetTab: "studio",
    targetTool: "contact",
    targetHint: "Opens the Client Contact Proof Sheets maker inside Studio Lab.",
    howItWorks: [
      "Upload multiple photographs from your session into the Dimension Studio workspace.",
      "Choose your contact sheet layout and grid arrangement to display all frames neatly with reference labels.",
      "Add optional text or studio proof watermarking to protect unpurchased preview sheets before sending them to clients.",
      "Export the high-resolution contact sheet image to share via email, messaging apps, or a client proofing link.",
    ],
    features: [
      {
        title: "Numbered Reference Grids",
        description:
          "Each photo cell is cleanly indexed so clients can simply reply with their chosen frame numbers instead of describing photos.",
      },
      {
        title: "Optional Studio Watermarking",
        description:
          "Apply corner or subtle tiled proof watermarks to protect unretouched previews before final delivery.",
      },
      {
        title: "High-Resolution Print & Digital Export",
        description:
          "Download sharp contact sheets ready for printing at the studio or emailing directly to clients and art directors.",
      },
      {
        title: "Fast Local Assembly",
        description:
          "Arrange large contact sheets straight inside your browser without waiting on slow server uploads.",
      },
    ],
    useCases: [
      "Portrait, wedding, and event photographers sending numbered proof sheets so clients can select retouching favorites.",
      "Creative directors and fashion studios printing shoot reference sheets for production binders and lighting review.",
      "Archivists and educators creating clean catalog index pages for photo collections.",
    ],
    faqs: [
      {
        question: "Can I add a watermark across my client proof sheet?",
        answer:
          "Yes. You can configure optional watermark text, opacity, tone, and placement (corner or tiled) directly in the Contact Sheet builder before exporting.",
      },
      {
        question: "How do clients pick photos from a contact sheet?",
        answer:
          "Each frame is clearly organized and labeled on the sheet so clients can send back the exact numbers or filenames they want edited or printed.",
      },
      {
        question: "Can I export contact sheets for both screen sharing and printing?",
        answer:
          "Yes. Export high-resolution sheets that remain readable both on phones/laptops and when printed on standard lab or office paper.",
      },
    ],
    relatedSlugs: ["passport-photo-maker", "image-to-pdf", "image-resizer"],
  },
];

export const SEO_PAGE_MAP: Record<string, SeoPageDefinition> = Object.fromEntries(
  SEO_PAGES.map((page) => [page.slug, page])
);

export function getSeoPageByPath(pathname: string): SeoPageDefinition | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") return null;
  const slug = clean.startsWith("/") ? clean.slice(1) : clean;
  if (slug.includes("/")) return null;
  return Object.prototype.hasOwnProperty.call(SEO_PAGE_MAP, slug)
    ? SEO_PAGE_MAP[slug]
    : null;
}

// Planned editorial guides for future SEO expansion (linked once full articles are authored)
export const PLANNED_GUIDE_TOPICS: {
  title: string;
  targetSlug: string;
  summary: string;
}[] = [
  {
    title: "How to Resize an Image to 50KB Online",
    targetSlug: "image-compressor",
    summary: "Choosing pixel dimensions, format, and quality settings for strict upload forms.",
  },
  {
    title: "How to Make a 300 DPI Passport Photo",
    targetSlug: "passport-photo-maker",
    summary: "Preparing US, UK/EU, and Canada photo sizes and printing sheets at 100% scale.",
  },
  {
    title: "How to Resize a Signature to 20KB",
    targetSlug: "signature-resizer",
    summary: "Cleaning paper shadows and exporting compact white-background JPG signatures.",
  },
  {
    title: "How to Convert Multiple Photos into One PDF",
    targetSlug: "image-to-pdf",
    summary: "Ordering scans, selecting A4 or Letter size, and keeping documents readable.",
  },
  {
    title: "How to Convert HEIC Images to JPG",
    targetSlug: "image-converter",
    summary: "Opening iPhone photos in the browser and saving widely compatible JPG or WebP files.",
  },
  {
    title: "How to Split an Image into a 3×3 Instagram Grid",
    targetSlug: "instagram-grid-splitter",
    summary: "Framing seams and posting numbered slices in the right reverse sequence.",
  },
  {
    title: "How to Create a Favicon for a Website",
    targetSlug: "favicon-generator",
    summary: "Generating ICO, Apple Touch, and PWA icons with clean webmanifest markup.",
  },
];
