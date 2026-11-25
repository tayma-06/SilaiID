# silaiD — Product Blueprint

**Product:** silaiD  
**Subsystem:** SilaiID — Personal Measurement & Fit Identity  
**Platforms:** Web, Android and iOS  
**Market focus:** Bangladesh-first, with an initial focus on personalized clothing, tailoring, and beauty.

## 1. Product vision

silaiD is an AI-assisted personal fashion platform that allows users to transform clothing inspiration into customized designs, visualize garments on themselves or a personalized avatar, explore coordinated makeup and styling, and communicate clear construction instructions to a tailor.

The product connects inspiration, personalization, visualization, and real-world garment creation.

**Core promise:** See it. Style it. Make it yours.

### The problem

People often discover clothes they love online but struggle to recreate them accurately.

A reference photo rarely communicates all the details a tailor needs. Measurements are repeatedly shared, design changes are misunderstood, and the finished garment may differ from what the customer imagined.

At the same time, users may struggle to visualize whether a design suits them, what makeup complements it, or how to combine it with clothes they already own.

### Our solution

silaiD provides a connected workspace where users can:

1. Upload a clothing inspiration photograph.
2. Receive AI suggestions about visible garment details.
3. Customize the design through visual controls.
4. Apply their saved SilaiID measurements.
5. Inspect a simplified, measurement-informed body avatar.
6. Generate a photograph-based virtual try-on when supported.
7. Explore makeup, personal colors, and accessories.
8. Save their complete look.
9. Export meaningful tailoring instructions.
10. Share an approved tailoring request through Applink.

## 2. Target users

**Primary:** Students and young adults in Bangladesh who wear customized kurtis, kameez, dresses, salwar kameez, and other tailored clothing.

**Secondary:** Customers of independent tailors and boutiques who want clearer design communication and reusable measurements.

**Future:** Fashion enthusiasts looking for integrated wardrobe management, virtual styling, color analysis, and shopping assistance.

Our initial product does not require tailors to install an app or join a marketplace. Users can continue working with their existing tailors.

## 3. Product modules

### Module 1 — SilaiID: Personal Fit Identity

Purpose: Store and reuse the measurements and preferences needed to create personalized garment designs.

**Features**

- Multiple measurement profiles.
- Metric and imperial units.
- Measurement guidance and illustrations.
- Measurements with clear definitions.
- Body measurements separated from garment dimensions.
- Preferred fit: fitted, regular, comfortable, loose.
- Measurement version history.
- Measurement validation and correction.
- Optional additional measurements by garment type.
- Reusable avatar configuration.
- Fit feedback from previously made garments.

**Essential design decision:** SilaiID is the source of measurement information, not proof that a garment will fit without tailoring adjustments.

### Module 2 — AI Design Studio

Purpose: Convert clothing inspiration into an editable garment design.

**Features**

- Upload or photograph a garment.
- AI-recognized visible attributes.
- Display unknown and ambiguous attributes.
- Review and correct predictions.
- Choose garment type, silhouette, neckline, sleeve style, sleeve length, garment length, color, fabric, pattern and decoration.
- Specify front and back details separately.
- Add closures, lining, pockets, embroidery placement and personal notes where relevant.
- Preview customization on a garment illustration or mannequin.
- Save versions and undo changes.
- Export the confirmed design into downstream features.

An AI prediction must never silently become a confirmed tailoring instruction.

### Module 3 — Avatar & Fit Visualization

Purpose: Let users see a simplified representation of their proportions and the customized garment.

**Features**

- Choose a base avatar.
- Enter height and additional measurements where needed.
- Adjust approximate body proportions.
- Display a garment silhouette on the avatar.
- Rotate between front, side and back views.
- Compare different garment lengths and silhouettes.
- Inspect how design parameters change the appearance.
- Save an avatar configuration to SilaiID.

**Limitation:** This is a proportion-informed visualization, not an accurate cloth simulation or guarantee of fit.

The initial avatar should represent the user's approximate proportions without claiming exact body reconstruction.

### Module 4 — Virtual Clothing Try-On

Purpose: Generate a visual approximation of how a selected garment could look on the user.

**Features**

- Upload a user photograph.
- Choose an existing garment or compatible saved design.
- Review privacy and processing consent.
- Generate a try-on result using a real model.
- Compare input and output.
- Zoom into details.
- Save, download or delete the result.
- Provide meaningful failure and retry states.

Two workflows must remain distinct:

**Original-garment try-on:** The selected source garment is applied to the person's photo.

**Customized-garment try-on:** A visually updated garment representation must first be created from the user's design changes. Only then should try-on use the customized asset.

The product must never show a try-on of an unchanged garment while claiming that the user's edits were applied.

### Module 5 — Beauty & Personal Color Studio

Purpose: Let users explore makeup and colors that complement their appearance, preferences, and saved outfits.

**Features**

- Upload or capture a face photograph.
- Check image quality and lighting.
- Explore Korean-inspired four-season and twelve-season color palettes.
- Compare virtual color drapes.
- Choose preferred palettes manually.
- Virtual lipstick preview.
- Virtual blush and eyeshadow preview.
- Foundation shade-family exploration.
- Glasses and accessory previews.
- Save beauty preferences and completed looks.
- Match makeup colors to a selected outfit.

Seasonal color analysis and foundation suggestions are exploratory recommendations, not definitive measurements from a selfie.

### Module 6 — My Closet

Purpose: Organize clothes already owned by the user.

**Features**

- Upload wardrobe photographs.
- Suggest garment attributes with AI.
- Edit and save item details.
- Add occasion, color, fabric, fit and season tags.
- Create outfit combinations.
- Mark favorite or frequently used items.
- Connect existing clothes to styling suggestions.
- Maintain a private wardrobe collection.

### Module 7 — AI Stylist

Purpose: Provide fashion and beauty recommendations based on actual user information.

**Features**

- Natural-language styling requests.
- Occasion-based recommendations.
- Personal color and beauty preferences.
- Saved wardrobe awareness.
- Coverage and modesty preferences.
- Budget preferences.
- Outfit and accessory coordination.
- Explanations for recommendations.
- Save suggested looks.

The assistant must use actual wardrobe records and clearly distinguish suggested purchases from items already owned.

### Module 8 — Tailoring Studio

Purpose: Convert a confirmed design into clear, practical instructions for garment creation.

The output is a **Tailoring Specification**, not a generic AI-generated description.

**Required information**

- Design ID and version.
- Reference photograph.
- Garment category and style.
- Front and back design views.
- Confirmed neckline and construction details.
- Sleeve type, length and finish.
- Desired garment length and silhouette.
- Fabric and lining specifications.
- Colors, pattern and embellishment placement.
- Confirmed body-measurement snapshot.
- Preferred finished garment dimensions, if known.
- Fit preference.
- Custom instructions.
- Unresolved items requiring tailor confirmation.
- Date and approval status.

**Rules**

- Never invent precise dimensions.
- Never equate body measurements with garment measurements.
- Do not automatically invent seam allowance, fabric quantity or ease.
- Flag missing construction decisions.
- Include actual design details rather than decorative filler.
- Allow the tailor to confirm cutting and construction requirements.

**Output**

A clean two-page PDF where possible:

**Page 1 — Visual Design Sheet:** Reference, preview, labeled design details and a short garment specification.

**Page 2 — Measurements & Construction:** Measurement table, fit preference, construction decisions, notes, unresolved questions and version information.

A Bangla-friendly tailoring summary can be added without replacing the structured technical details.

### Module 9 — Applink Communication

Purpose: Bridge the digital design workflow and customers' existing tailors.

**Features**

- Explicit permission before sharing.
- SMS tailoring request references.
- Approved sender and recipient configuration.
- Real delivery status tracking.
- Optional tailor responses when inbound SMS is provisioned.
- Message history.
- Shared request status.

Phone verification is planned but must not activate unwanted subscriptions.

Only approved transactional operations may run. Private photos and measurements are not included directly in SMS messages.

### Module 10 — Shop & Discover

Purpose: Help users find relevant garments, makeup and accessories.

**Future features**

- Similar garment discovery.
- Product matching by category and color.
- Local boutique listings.
- Foundation and lipstick shade catalogs.
- Verified prices and offers.
- Product availability and retailer links.

No fabricated retailers, prices or discounts.

## 4. Product principles

1. **Personalization before automation.** User choices take priority over AI predictions.
2. **Visual feedback first.** Editing a garment should produce a visible change wherever technically supported.
3. **One reusable identity.** Measurements and preferences should not require repeated entry.
4. **Honest previews.** Garment illustrations, avatars and AI try-ons must be labeled according to what they actually show.
5. **Practical outputs.** The tailoring PDF must support real conversations with a tailor.
6. **Privacy by default.** Body photographs, face images and measurements are private.
7. **Bangladesh-first usability.** Support familiar garment types, Bangladeshi measurements and accessible tailoring communication.
8. **Cross-platform continuity.** A saved design should open consistently on the website and mobile app.

## 5. Cross-platform architecture

**Website:** Existing Next.js application.

**Mobile:** Expo React Native application for Android and iOS.

**Shared backend:** Existing FastAPI service.

**Development database:** Existing SQLite, without destructive migration.

**Production database target:** PostgreSQL.

**AI services:** Separate replaceable inference providers behind FastAPI.

**Storage:** Private user media storage with authorization and deletion controls.

**Shared application data:** Accounts, measurements, designs, garment attributes, color preferences, wardrobe, AI jobs, previews, tailoring exports and communication records.

The website and mobile application have different navigation and screen layouts but use the same backend records.

## 6. Core product data

The fundamental object in silaiD is a **Design**, which should reference:

- Original inspiration image.
- AI analysis and provider metadata.
- User-confirmed garment attributes.
- Design version.
- Selected SilaiID measurement version.
- Edited garment preview.
- Avatar preview, if generated.
- Photograph-based try-on, if generated.
- Linked beauty look, if selected.
- Tailoring specification and export version.
- Fit feedback, once the garment has been made.

These must be distinguishable records. Saving a new design version should not silently replace the measurements or visual assets used by an older tailoring card.

## 7. What is currently implemented?

Based on the existing development reports:

| Module | Status |
|---|---|
| Accounts and authentication | Implemented locally |
| Measurement profiles and history | Implemented locally |
| AI garment recognition | Real local inference verified |
| AI prediction correction | Implemented |
| Design editor | Partial — form-based customization |
| Tailoring PDF | Implemented, requires major improvement |
| Personalized fit avatar | Not implemented |
| Photograph-based virtual try-on | Experimental, actual inference unverified |
| Beauty and makeup | Not implemented |
| Personal color analysis | Not implemented |
| Digital wardrobe | Not implemented |
| AI Stylist | Not implemented |
| Applink SMS | Implemented locally, live approval pending |
| Android/iOS app | Not verified as implemented |
| Public deployment | Not complete |

These are implementation reports, not independent source-code audit results.

## 8. Release scope

### Release A — AppQuest MVP

The smallest coherent demonstration should show:

- User measurements stored in SilaiID.
- Real garment recognition.
- Visual editing of meaningful garment details.
- A basic personalized avatar or explicitly labeled mannequin preview.
- A useful tailoring specification.
- Approved Applink communication demonstrated through a genuine transaction if provisioning is available.

Existing tests and working features must remain functional.

### Release B — Personal Fashion Experience

Add:

- Real photograph-based virtual try-on.
- Improved garment customization previews.
- Personal Color Studio.
- Lipstick and blush overlays.
- Saved complete looks.
- Android application using the shared backend.

### Release C — Complete Styling Platform

Add:

- More realistic 3D garment rendering.
- Wider beauty customization.
- Digital wardrobe.
- LLM fashion stylist.
- Accessories and product discovery.
- iOS testing and release preparation.

**Completion standard:** A feature is complete only when its real user interaction, backend persistence, relevant inference or rendering, errors, and tests work. A page containing sample cards is not a completed feature.