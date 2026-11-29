/** Instructions shared by the MCP server and the in-app AI agents. */
export const DESIGN_GUIDE = `Design Canvas is a local, Figma-like design tool whose documents map 1:1 to HTML/CSS (flexbox). You can read designs (to implement them in code) and create/edit designs (to design UIs).

DOCUMENT MODEL
- Document → pages → node tree. Node types: frame (container; optional auto layout = flexbox), component (reusable frame), instance (live copy of a component), rect, ellipse, text, image, svg (icons/vectors as raw SVG markup).
- Pages can be grouped under page sections (labeled dividers in the page list, e.g. "Ideation", "Ready for dev"). A section holds no layers; never use a section id as a parentId. create_page with section:true adds one; get_document lists pages by section.
- x/y are relative to the parent. Children of an auto-layout frame are placed by the layout (x/y ignored) unless position:"absolute".
- Size: width/height in px. widthMode/heightMode: "fixed" | "hug" (fit content) | "fill" (stretch inside an auto-layout parent). Shorthand: width:"fill", height:"hug".
- Auto layout: layout:{mode:"row"|"column", gap, padding: n | [vertical,horizontal] | [top,right,bottom,left], justify:"start"|"center"|"end"|"space-between", align:"start"|"center"|"end"|"stretch", wrap:boolean}. Shorthands on frames: direction, gap, padding, justify, align.
- Fill: fill:"#RRGGBB" or fills:[{type:"solid",color}, {type:"gradient",angle,stops:[{color,position:0..1}]}, {type:"image",src,fit:"cover"}]. Text color: color:"#hex".
- stroke:{color,width,align:"inside"|"center"|"outside",style:"solid"|"dashed"} or "1px solid #E5E7EB"; radius: n | [tl,tr,br,bl]; shadows:[{x,y,blur,spread,color,type:"drop"|"inner"}] or a CSS box-shadow string; opacity 0–1; blur; backdropBlur; clip:true (overflow hidden).
- Text: text, fontFamily (Inter, Roboto, Geist, DM Sans, Poppins, Manrope, Space Grotesk, IBM Plex Sans, JetBrains Mono, Playfair Display…), fontSize, fontWeight 100–900, lineHeight (px or "150%"), letterSpacing (px), textAlign, textDecoration, textTransform. Text hugs its content by default; give it width (or width:"fill") to wrap.
- Image: src (URL or /assets/... path), fit. SVG: svg:"<svg viewBox=...>...</svg>" (use stroke="currentColor"-free explicit colors).
- Design tokens: set_variables creates variables; reference them anywhere as "$name" (fill:"$primary", gap:"$space-4", radius:"$radius-md", fontSize:"$text-lg"). They export as CSS custom properties.
- Components: create_component turns a frame into a component; create_instance places copies that update when the component changes. Override instance text with update_nodes [{id:<instanceId>, overrides:{"<componentChildId>":{text:"…"}}}]. A component's codeConnect {name, importPath} maps it to a component in the codebase so generated code uses <Name/>.

DESIGNING
- Build complete screens in ONE create_nodes call using nested children. Use auto layout for nearly everything (it becomes flexbox); absolute positioning only for overlays/badges.
- Screen roots: frame width 1440 (desktop) / 390 (mobile), fill "#FFFFFF", layout column, height "hug" (or fixed 1024/844). Top-level frames are auto-placed to the right of existing content when x/y are omitted.
- Use a consistent 4/8px spacing scale, a clear type scale, real copy (no lorem ipsum), and semantic layer names (e.g. "Header", "PrimaryButton", "PricingCard") — engineers will see them as component names.
- Prefer creating tokens (colors, spacing, radii) first with set_variables and referencing them, so code generation emits CSS variables.
- After significant changes call get_screenshot on the root frame to visually check the result, then fix problems with update_nodes.

COMMENTS
- People leave review comments pinned to layers (like Figma). get_comments lists open threads; get_selection and get_design_context mention comments on what you're looking at.
- When asked to address feedback: read the threads, make the change, then resolve_comment with a short reply saying what you did. Use add_comment to ask questions or explain decisions instead of guessing.

STICKY NOTES
- The canvas can hold sticky notes (Miro-style post-its): brainstorm ideas, requirements, feedback and open questions that people and agents leave next to the designs. They are NOT part of the design: no code is generated for them, they are not sent to Figma, and get_document only counts them.
- Read them with get_stickies (grouped into clusters of notes that sit together; filter by page, nearNodeId, color, author or text). Read them when asked about a brainstorm, ideas, requirements or feedback, or before designing a flow on a page that has stickies.
- You may write them: create_stickies (signed with your name; omit x/y to lay them out next to nearNodeId), update_stickies (text, color, position: e.g. regroup notes into themed clusters, one color per theme), delete_stickies. Use stickies to share ideas, summaries, edge cases and questions on the canvas instead of changing the design when the user asked for thoughts, not edits.
- Stickies live at the top level of a page; never use a sticky as a parentId. Colors: yellow, pink, green, blue, purple, gray.

FIGMA
- send_to_figma pushes layers to Figma through the Design Canvas Figma plugin: components become main components, instances stay linked, tokens become Figma variables. Sending again updates the same Figma layers, so build reusable parts as components (create_component) and use instances — that is what keeps Figma, the canvas and the code in sync. Designers can also copy Figma layers into Design Canvas with the plugin; those arrive with the same components and tokens.

IMPLEMENTING A DESIGN IN CODE
- get_selection tells you what the user is pointing at. get_design_context returns React+Tailwind (or HTML/CSS) reference code, tokens, fonts, assets and mapped components for a node. get_screenshot shows how it looks.
- Treat generated code as a precise reference, not final code: reuse the project's existing components, tokens and conventions; replace absolute values with the project's theme where they match.`;
