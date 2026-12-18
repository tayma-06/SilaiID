# silaiD — Information Architecture & UX Specification

## Part 1 — Navigation architecture

### Website

The website should use the existing sidebar navigation.

**Primary navigation**

- Workspace
- Design Studio
- Try-On Studio
- Beauty Studio
- My SilaiID
- My Closet
- AI Stylist
- My Designs

**Secondary navigation**

- Fit History
- Tailoring Requests
- Settings
- Help

Shop & Discover can appear as a later addition, rather than taking permanent space before the service exists.

### Mobile application

Use four primary bottom tabs:

**Home | Design | Beauty | You**

The Home screen contains entry points to Try-On, Closet and AI Stylist.

The You tab contains SilaiID, saved designs, fit history, tailoring requests, settings and account controls.

Navigation should preserve the user's work when switching tabs.

---

## Part 2 — Screen specifications

## Screen 01 — Welcome & Account Setup

**Purpose:** Introduce silaiD and make account creation understandable.

**Content**

- silaiD logo.
- Short explanation of the product.
- Create account.
- Sign in.
- Continue to a guided workspace introduction.

**UX requirements**

- Avoid asking for all body measurements immediately.
- Explain which features require a SilaiID profile.
- Make photograph and measurement privacy understandable.
- Preserve existing secure email/password authentication.
- Add approved phone verification later without breaking accounts.

**Mobile:** Simple full-screen onboarding with prominent actions.

**Website:** Elegant landing layout using the existing brand style.

## Screen 02 — My Workspace

**Purpose:** Show the user's current projects and next useful action.

**Content**

- Personalized greeting.
- Primary Create a Design action.
- Recent designs with actual thumbnails.
- SilaiID completion status.
- Resume unfinished design.
- Quick access to Try-On and Beauty.
- Latest saved looks.
- Tailoring request status when available.

**Empty state**

For a first-time user, show three meaningful starting actions:

- Start with a clothing photo.
- Create your SilaiID.
- Explore makeup and colors.

**Avoid:** A homepage dominated by decorative text while the actual features are hidden.

## Screen 03 — SilaiID Measurement Setup

**Purpose:** Create a reusable fitting profile.

**Content**

- Profile name.
- Preferred unit.
- Measurements grouped by body area.
- Illustration showing where each measurement is taken.
- Body circumference versus finished garment dimension labels.
- Save new measurement version.
- Optional garment-specific measurements.
- Fit preference.

**Important behavior**

Switching between inches and centimeters must convert the displayed values correctly without changing the stored physical dimensions.

Outlier warnings should explain possible mistakes without making unsupported assumptions about the user's body.

For example, a shoulder width of 44 inches should prompt the user to confirm the measurement type and unit.

**Primary action:** Save SilaiID version.

**Next action:** Create My Avatar.

## Screen 04 — My Fit Avatar

**Purpose:** Show the user's approximate body proportions.

**Layout**

**Left:** Body avatar.

**Right:** Measurements, proportion controls and display options.

**Interactions**

- Select base avatar.
- Enter additional dimensions when necessary.
- Rotate the avatar.
- Switch front, side and back views.
- Reset to saved SilaiID values.
- Show which proportions are estimated.
- Save avatar settings.

**Important distinction**

This screen creates a proportion-informed visual representation. It cannot derive a uniquely accurate body shape from a small number of measurements.

**Primary action:** Use this avatar in Design Studio.

## Screen 05 — New Design / Inspiration

**Purpose:** Start a garment design.

**Content**

- Upload photograph.
- Drag-and-drop on desktop.
- Camera or gallery on mobile.
- Image preview.
- Photo suitability checks.
- Start from a blank garment template.
- AI analysis availability.

**Primary action:** Analyze Inspiration.

**Alternative action:** Continue Without AI.

**Behavior**

The uploaded image remains visible throughout the design process.

If AI is unavailable, explain the reason and provide manual editing.

## Screen 06 — AI Garment Review

**Purpose:** Confirm what the model actually recognized.

**Layout**

**Left:** Original garment image.

**Right:** Editable AI suggestions.

**Editable fields**

- Garment category.
- Silhouette.
- Neckline.
- Sleeve length.
- Sleeve style.
- Main colors.
- Fabric appearance.
- Visible pattern.
- Decorations.
- Other observable details.

**State handling**

Every suggestion must be distinguishable as:

- Recognized.
- Uncertain.
- Unknown.
- Not visible.
- Manually corrected.

Do not display schema-parsing failures as if they were model uncertainty.

**Primary action:** Confirm Recognized Details.

## Screen 07 — Visual Design Studio

**Purpose:** Customize clothing while seeing the result.

This should become the most important interface in silaiD.

### Desktop layout

**Left panel — Design controls**

- Garment type.
- Neckline.
- Sleeves.
- Silhouette.
- Length.
- Color.
- Fabric.
- Decorations.
- Construction details.

**Center — Visual canvas**

- Current garment illustration or compatible editable preview.
- Zoom controls.
- Front/back toggle.
- Visible changes after selecting options.
- Original-image comparison.

**Right panel — Design summary**

- Current choices.
- SilaiID profile.
- Unsaved changes.
- Version information.
- Tailoring notes.
- Next actions.

### Mobile layout

- Large preview canvas at the top.
- Swipeable editing categories.
- Bottom sheets for selecting variations.
- Persistent Save and Next actions.
- Compact version history and undo.

### Design control examples

**Necklines:** Round, V-neck, square, boat, sweetheart, collar variations.

**Sleeves:** Sleeveless, cap, short, puff, three-quarter, full, gathered and bell.

**Silhouettes:** Straight, A-line, flared, fitted, relaxed, wrap.

**Detail options:** Ruffles, pleats, lace, embroidery, borders, buttons, pockets and lining.

Unsupported garment-specific options must not appear as if they can be applied universally.

### Important functionality

Choosing a new neckline should visibly alter a compatible design preview.

If the available renderer cannot show a modification, clearly indicate that the change is saved as a specification but not visualized.

**Primary actions**

- Save Draft.
- Preview on Avatar.
- Try On Me.
- Prepare Tailoring Sheet.

## Screen 08 — Avatar Outfit Preview

**Purpose:** Show the customized outfit on the user's saved avatar.

**Content**

- Fit avatar.
- Selected garment representation.
- Front, side and back views.
- Design version.
- SilaiID version.
- Garment color and silhouette options.
- Length comparison.

**Interactive controls**

- Rotate.
- Zoom.
- Toggle garment layers.
- Compare two design variations.
- Return to editor.

**Primary action:** Continue to Tailoring Sheet or Try On Me.

**Important:** Label the preview as approximate. Never display simulated tightness, stretch or ease as an established physical fact without a validated garment-simulation model.

## Screen 09 — Try-On Studio

**Purpose:** Show a real AI-generated photograph-based clothing preview.

**Content**

- Choose a saved garment or supported design.
- Upload a suitable full-body photograph.
- Photograph guidelines.
- Private processing consent.
- Generation status.
- Error and retry handling.

**Results**

- Original photograph.
- Generated try-on image.
- Before-and-after comparison.
- Download.
- Save.
- Delete.
- Return to design.

**Critical rule**

The selected garment asset used in inference must be identified.

If a customized outfit has not been rendered into a suitable garment image, the application must not claim it is previewing those customizations.

**Primary action:** Generate Try-On.

## Screen 10 — Tailoring Sheet Builder

**Purpose:** Turn the garment into an actionable specification.

**Layout**

**Left:** Editable design requirements.

**Right:** Live PDF preview.

**Sections**

- Garment overview.
- Front and back design details.
- Fabrics and decorations.
- SilaiID measurement snapshot.
- Finished garment dimensions, if known.
- Fit preference.
- Tailor questions.
- Additional instructions.

**Behavior**

- Prevent blank or contradictory exports where practical.
- Clearly label unresolved construction details.
- Use measurements from the selected version.
- Allow annotation of a sketch or preview.
- Preserve the submitted specification as a versioned snapshot.

**Primary actions**

- Confirm Design.
- Download PDF.
- Share Tailoring Request.

## Screen 11 — Tailoring Requests

**Purpose:** Let the user contact their selected tailor using Applink.

**Content**

- Select or enter a permitted tailor contact.
- Review the exact SMS contents.
- Confirm permission and recipient.
- Send only when the real provider is approved.
- See request status and delivery information.
- View incoming replies when the service is provisioned.

**Important states**

- Draft.
- Awaiting approval.
- Ready to send.
- Sending.
- Provider accepted.
- Delivered, when confirmed.
- Failed.
- Tailor acknowledged, if confirmed.

A provider-accepted SMS is not automatically proof that it reached the handset.

## Screen 12 — My Designs

**Purpose:** Manage saved garment projects.

**Content**

- Image-based design cards.
- Draft and confirmed status.
- Design versions.
- Last edited date.
- Associated measurement profile.
- Avatar preview, if available.
- Try-on preview, if available.
- Tailoring PDF.
- Duplicate design.
- Delete.

**Mobile:** Two-column photo grid where screen size permits.

**Website:** Filterable visual gallery.

## Screen 13 — Beauty Studio Home

**Purpose:** Make beauty a core silaiD experience.

**Main actions**

- Find My Colors.
- Try Makeup.
- Style With My Outfit.
- Explore Glasses & Accessories.

**Content**

- Saved beauty looks.
- Recently used shades.
- Preferred seasonal palettes.
- Connected outfits.

The user should not have to complete tailoring measurements to explore makeup.

## Screen 14 — Personal Color Studio

**Purpose:** Explore suitable-looking color combinations.

**Flow**

1. Upload or capture a selfie.
2. Receive neutral-lighting guidance.
3. Confirm usable image quality.
4. Explore seasonal palette candidates.
5. Compare virtual drapes.
6. Manually choose preferred results.
7. Save personal color preferences.

**Interactive interface**

- Face photo in the center.
- Color swatches below or beside it.
- Color family selector.
- Compare two palettes.
- Save colors to SilaiID style preferences.

**Important**

Show personal color analysis as a creative styling method, not an objective classification of someone's attractiveness or precise skin properties.

## Screen 15 — Virtual Makeup Studio

**Purpose:** Let users experiment with beauty choices on their photograph.

**Layout**

**Center:** Face image with localized cosmetic overlays.

**Controls**

- Lipstick.
- Blush.
- Eyeshadow.
- Eyeliner, when supported.
- Makeup intensity.
- Foundation shade exploration.
- Glasses.
- Before/after toggle.
- Reset.
- Save Look.

**Behavior**

- Detect face landmarks.
- Align overlays to appropriate regions.
- Allow adjusting the effect.
- Re-render quickly as users choose shades.
- Handle faces that cannot be detected.

**Important**

Foundation matching must remain a shade exploration feature unless reliable product-specific evaluation and calibration are available.

**Primary action:** Save Beauty Look.

## Screen 16 — Complete My Look

**Purpose:** Combine clothing and beauty into one saved outfit.

**Content**

- Selected dress or garment.
- Saved try-on, when available.
- Selected makeup.
- Color palette.
- Matching accessories.
- Occasion.
- Notes.
- Save combined look.

**Example**

A user chooses a light-blue dress, previews a rose lipstick and silver accessories, and saves the entire combination as a wedding guest look.

The combined look should link to existing records rather than duplicate disconnected information.

## Screen 17 — My Closet

**Purpose:** Organize clothing already owned by the user.

**Content**

- Add garment.
- Photo gallery.
- Clothing categories.
- Tags and filters.
- AI attribute suggestions.
- Saved combinations.
- Favorites.
- Choose item for styling.

**Primary actions**

- Add Clothing.
- Create Outfit.
- Ask AI Stylist.

## Screen 18 — AI Stylist

**Purpose:** Offer contextual fashion assistance.

**Interface**

- Chat-style input.
- Occasion suggestions.
- Wardrobe item selectors.
- Budget and coverage preferences.
- Recommended outfit cards.
- Makeup and accessory suggestions.
- Save recommendations.

**Example request**

"Make an outfit for an Eid dinner using my saved blue kameez, with soft makeup and no new purchases."

**Required behavior**

The system must distinguish owned items from hypothetical or recommended purchases.

**Primary action:** Save Recommended Look.

## Screen 19 — Fit History

**Purpose:** Learn from actual tailored garments.

**Content**

- Select a completed design.
- Fit outcome.
- Fit by body region.
- Notes and optional photographs.
- Alterations required.
- Tailor comments.
- Link to measurement and design versions.

**Primary action:** Save Fitting Feedback.

This data may improve future recommendations, but it must not silently overwrite existing body measurements.

## Screen 20 — Profile, Privacy & Settings

**Purpose:** Control account and sensitive personal information.

**Content**

- Account settings.
- SilaiID versions.
- Default measurement units.
- Preferred garment categories.
- Coverage and styling preferences.
- Photo storage and deletion.
- External inference permissions.
- Connected services.
- Notification preferences.
- Account deletion and export.

---

## Part 3 — UX consistency rules

### Rule 1 — One design, many uses

A saved garment design should be reusable in:

- Design Studio.
- Avatar Preview.
- Try-On Studio.
- Complete My Look.
- Tailoring Sheet.
- My Designs.
- Fit History.

### Rule 2 — Three separate visual representations

**Garment Preview:** Shows the edited clothing design.

**Avatar Preview:** Shows the garment representation on an approximate personal body model.

**Photo Try-On:** Shows a generated image of a person wearing a selected garment.

These must not be confused with one another.

### Rule 3 — Separate AI output and user-confirmed information

The model may propose attributes, but the confirmed design must preserve the user's corrections.

### Rule 4 — Never replace practical information with decorative wording

Tailoring PDFs, construction details, measurements and material specifications must be meaningful.

### Rule 5 — Mobile is not a compressed desktop website

Mobile screens should use camera-first flows, bottom sheets, touch gestures and appropriately sized controls.

### Rule 6 — No fake functionality

If a feature has not been implemented, do not show successful results or imply that inference occurred.

### Rule 7 — Privacy is visible

Every photograph-processing workflow should communicate what happens to the image, where processing occurs, and how the user can delete it.

### Rule 8 — Preserve progress

A user must be able to leave an unfinished design, return later, and continue without losing confirmed data.