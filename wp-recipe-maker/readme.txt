=== WP Recipe Maker ===
Contributors: BrechtVds, BirtheVdm
Donate link: https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=QG7KZMGFU325Y
Tags: recipe, recipes, food, cooking, schema
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 7.2
Stable tag: 20.0.1
License: GPLv2 or later
License URI: http://www.gnu.org/licenses/gpl-2.0.html

Customizable recipe cards for food bloggers, with a no-code Template Editor and automatic Recipe schema for Google. Free to use.

== Description ==

WP Recipe Maker gives food bloggers customizable recipe cards and automatically adds Recipe schema to help search engines understand their recipes. It's free to use on any number of sites.

Already have a recipe written out? Paste it into the recipe editor and review the ingredients and steps before adding them. As you edit, you can preview the card at desktop or phone width. Publish it in any WordPress post or page, where readers can jump to the recipe, print a copy, or leave a star rating with their comment.

[See WP Recipe Maker in action](https://demo.wprecipemaker.com/).

= What the free plugin includes =

**Recipe SEO**

* WP Recipe Maker automatically adds Recipe structured data in JSON-LD format. This can make your recipes eligible for rich results in Google Search.
* Open Checks in the recipe editor to see which details are missing and jump to the field that needs attention. WP Recipe Maker also integrates with the Yoast SEO and Rank Math schema graphs.
* Add ItemList schema to recipe roundups and HowTo schema to non-food tutorials.

**Managing your recipes**

* On the Manage page, save a combination of filters, columns, and sorting as a view. When you return to your recipe list, open that view to pick up where you left off.

**Customizable recipe cards**

* Start with a free template and personalize it with drag-and-drop blocks.
* Connect your site to [WPRM Kitchen](https://kitchen.wprecipemaker.com/templates) to browse and add more free recipe cards.
* Adjust the layout, colors, and fonts in the Template Editor to match your site.
* Preview a draft design with one of your own recipes at desktop or phone width. Readers see the new design when you publish it.

**Features for your readers**

* Give readers a jump-to-recipe button and a print view where they can choose the text size and whether to include photos.
* Add a recipe video or show a photo or video alongside an individual step.
* Let readers shop for ingredients with optional Instacart, Walmart, and Chicory integrations. Availability and setup vary by provider and region.

**WordPress editor support**

* Insert the WPRM Recipe block in the block editor or use the WP Recipe Maker button in the Classic Editor.
* Add a recipe with the Elementor widget or the Divi 5 recipe module. You can also use the recipe shortcode in other page builders.

= Paid plans (optional) =

Premium, Pro, and Elite install alongside the free plugin, so your recipes stay where they are. Premium adds adjustable servings, Cook Mode, in-card ratings, and affiliate links. With Premium, you can also request three personalized recipe card designs for your site in WPRM Kitchen at no extra cost. Pro adds nutrition calculation, unit conversion, and custom recipe fields. Elite adds Recipe Collections, meal planning, and recipe submissions. [Compare free and paid plans](https://bootstrapped.ventures/wp-recipe-maker/free-vs-premium/).

= Import from another recipe plugin =

WP Recipe Maker can import recipes from Tasty Recipes, WP Delicious, Create (formerly Create by Mediavine), WP Ultimate Recipe, Recipe Card Blocks by WPZOOM, Cooked, and other supported plugins.

Back up your site and install WP Recipe Maker alongside your current plugin. Start with one recipe and check its ingredient quantities and formatting before importing the rest. The [step-by-step import guide](https://help.bootstrapped.ventures/wp-recipe-maker/import-export/importing-recipes-from-other-plugins/) lists the supported plugins and walks you through the process.

== Installation ==

1. In your WordPress dashboard, go to Plugins > Add New Plugin and search for "WP Recipe Maker". Click Install Now, then Activate.
2. Open a post or page. Add the WPRM Recipe block in the block editor or click the WP Recipe Maker button in the Classic Editor to create your first recipe.

== Frequently asked questions ==

= Is WP Recipe Maker free? =

Yes! You can use WP Recipe Maker for free on any number of sites. If you choose a paid plan later, keep the free plugin active alongside the add-on.

= Where can I find a demo and documentation? =

Explore the [WP Recipe Maker demo](https://demo.wprecipemaker.com/) to see the recipe cards in action. The [help documentation](https://help.bootstrapped.ventures/wp-recipe-maker/) has step-by-step guides to recipe cards, templates, and troubleshooting. You can also join the [WP Recipe Maker email course](https://www.getdrip.com/forms/86388969/submissions/new) for help getting started.

= Do you offer support? =

Yes! Email [support@bootstrapped.ventures](mailto:support@bootstrapped.ventures) with your question. Our support team includes the people who build WP Recipe Maker.

= Where do I report security bugs? =

Please report security vulnerabilities through our [Patchstack Vulnerability Disclosure Program](https://patchstack.com/database/vdp/2aa3f3f5-8afc-4851-922c-1c181283227b). Patchstack handles verification, CVE assignment, and notifying our developers.

== Screenshots ==

1. A recipe card using the Meadow template.
2. A recipe card using the Chic template.
3. Search, filter, and organize recipes on the Manage page.
4. Add ingredients, instructions, photos, and other details in the recipe editor.
5. Insert a recipe card with the WPRM Recipe block in the block editor.
6. Add a recipe using the WP Recipe Maker button in the Classic Editor.
7. Customize your recipe card's layout and styling in the Template Editor.
8. Lemon Ricotta Pancakes in the Glacier recipe card template (Premium).
9. Show nutrition facts per serving on the recipe card (Premium).
10. Let readers rate a recipe and leave a comment directly from the recipe card (Premium).

== Changelog ==

= 20.0.1 =
* Improvement: YouTube video details are now opt-in. Choose the free WP Recipe Maker service or your own API key. Videos still play without either option.
* Improvement: Scroll through the full recipe on the Templates page and see previews scaled to fit each thumbnail
* Improvement: Explain when the Pin Recipe button contacts Pinterest in the suggested privacy policy text
* Fix: Template Editor could fail to open when WP Recipe Maker translations were loaded
* Fix: Recipe metadata panel in the WordPress admin bar could extend beyond the edge of the screen
* Fix: Regular posts could inflate recipe counts and cause unused terms to appear as used on the Manage page
* Fix: WPRM Kitchen could count the same visitor more than once across multiple days
* Fix: Elementor previews could omit the styles of the selected Roundup List template
* Fix: Recipe details could appear alongside the image in the Basic template
* Fix: Clicking a checkbox or radio button with the mouse could show the keyboard focus outline
* Fix: Unnecessary leave-page warning after successfully going back to version 10.9.3

= 20.0.0 =
* Feature: AI Agents access through the Abilities API and MCP
* Feature: Update existing recipes when changing the plural of an ingredient or unit
* Feature: Optional plural for the servings unit
* Feature: Timeline style for recipe times
* Feature: Individual pill styling for recipe tags
* Feature: Load external roundup details directly from websites, reducing reliance on Microlink API limits
* Feature: Tips get five new styles and an optional label
* Feature: As many custom recipe times as you want
* Feature: Completely redesigned recipe editor with live desktop and mobile previews
* Feature: Paste an entire recipe and automatically separate ingredients and instructions
* Feature: Compare and restore previous recipe revisions
* Feature: Save custom views on the Manage page
* Feature: Configurable recipe checks with direct links to missing information
* Feature: Settings history with the ability to restore previous values
* Feature: Template drafts and version history
* Feature: Find and remove missing items from Roundup Lists
* Improvement: Prevent simultaneous saves of the same recipe from overwriting each other
* Improvement: More Template Editor layout options, including borders, rounded corners, shadows, overlays and visibility controls
* Improvement: Responsive image sizing and focal point controls
* Improvement: Row backgrounds, alternating colors, spacing and dividers for recipe sections
* Improvement: More recipe control styling and alignment options, including vertical alignment, a text media toggle and jump navigation dividers
* Improvement: Redesigned roundup editor with a clearer layout and preview option
* Improvement: Friendlier error messages
* Improvement: Respect statistics consent from the WP Consent API in local Recipe Analytics and remove the visitor cookie when consent is withdrawn
* Improvement: Shorten the default Recipe Analytics visitor cookie lifetime to 90 days and make it configurable with a filter
* Improvement: Accessibility of admin controls
* Improvement: Redesigned print page header with an Options panel on phones, remembered choices and a faster PDF download
* Improvement: Faster recipe pages with deferred, on-demand scripts and styles
* Improvement: Redesigned Manage, Settings and Template Editor interfaces
* Improvement: Redesigned dashboard, reports, import and onboarding experience
* Fix: Singular/plural unit and ingredient names when merging or renaming terms
* Fix: Preserve recipe data on databases with limited character sets
* Fix: Visible instruction media when set to start hidden without a toggle
* Fix: Page jumping when toggling instruction media
* Fix: Ingredient ranges like "½ to 1" could be calculated as a negative amount
* Fix: Instacart quantities for ingredient ranges
* Fix: Pasting non-breaking spaces into the rich text editor
* Fix: Prevent PHP errors when saving recipes through REST API integrations that send JSON-encoded recipe data
* Fix: Backslashes in recipe fields being removed incorrectly
* Fix: Switching fonts in the Template Editor could stop a font from loading
* Fix: Recipe date and status with the public recipe type are stored correctly in every timezone
* Fix: Refresh the author name and URL in recipe metadata when the author changes
* Fix: Recipe times showed the unit twice in RSS feeds
* Fix: Prevent the Force video ratio setting from collapsing Raptive video ads in recipe cards
* Fix: Respect membership restrictions when displaying recipe cards and including recipe data in the page footer
* Fix: Missing Roundup List ItemList metadata when post content is rendered multiple times

= 10.9.3 =
* Fix: Harden tooltip handling to prevent stored cross-site scripting (thanks to Santh through Patchstack for reporting)
* Fix: Properly respect membership restrictions for recipe data, metadata, embeds, and favorites (thanks to Benjamin Kincses (Dextheking1) through Patchstack for reporting)
* Fix: Potential "headers already sent" warnings on print page
* Fix: PublishPress Revisions copies could become a recipe's parent post

= 10.9.2 =
* Fix: Prevent unauthorized disclosure of password-protected recipe content (thanks to wellknown.info for reporting)
* Fix: Prevent WP Recipe Maker fields from being changed through WordPress's generic Custom Fields for security reasons (thanks to Deva Parekh through Patchstack for reporting)
* Fix: Recipe metadata no longer output for password-protected posts
* Fix: Review count in recipe metadata
* Fix: Print buttons doing nothing when local storage is blocked or full
* Fix: Template Editor preview losing its width-based styling after switching templates
* Fix: Correctly use Create's new tab setting when import Create Lists
* Fix: PHP warning when saving a post with a recipe that has tips

= 10.9.1 =
* Fix: Template import compatibility with WordPress 7
* Fix: Prevent rich text settings from showing unsaved changes without user edits
* Fix: Prevent stale recipe editor suggestions
* Fix: Saving of templates when the database does not support transactions

= 10.9.0 =
* Feature: WPRM Kitchen Integration
* Feature: Video creator and interaction statistics metadata
* Feature: GRO Save to Email block
* Improvement: Include author URL in recipe metadata
* Improvement: Track Google Preferred Sources button clicks
* Improvement: Add video metadata refresh diagnostics
* Improvement: Avoid unnecessary rich text updates when selecting text
* Improvement: Compatibility with Public Post Preview for unpublished recipes
* Improvement: Update Hubbub Pinterest integration with legacy compatibility
* Improvement: Actionable SEO Metadata Checker
* Improvement: Equipment note parsing settings
* Improvement: Extra bundled fonts for the template editor
* Improvement: Printing workaround for Facebook's in-app browser
* Fix: Amazon Creators API notice dismissal
* Fix: Recipe schema publication timezone
* Fix: Debounce and serialize admin recipe searches
* Fix: Preserve inherited Divi 5 button padding in Visual Builder
* Fix: Honor unpublished recipe print permissions
* Fix: Prevent print page caching
* Fix: Prevent themes from breaking comment star clicks
* Fix: Omit empty author, description, image and ingredient values from recipe metadata
* Fix: Public recipe context for print and PDF
* Fix: Incorrectly showing some notices

= 10.8.5 =
* Improvement: Sync Recipe Status tool
* Fix: Empty recipes when parent post is not set and recipe is not published
* Fix: Ingredient name forms in split ingredient editor

= 10.8.4 =
* Fix: Display of unpublished recipes inside of published posts
* Fix: Error when trying to print unpublished recipe
* Fix: Singularize split ingredient units

= 10.8.3 =
* Fix: Inline ingredients display in recipe metadata

= 10.8.2 =
* Improvement: Instacart ingredient unit variations
* Improvement: Close icon for tooltips when opening on tap or keyboard
* Improvement: WPML 5 compatibility
* Improvement: Refresh video metadata in the background
* Improvement: Reduce frontend Premium translation payload
* Improvement: Reduced unnecessary category lookups when editing recipes
* Improvement: Reduce duplicate ingredient unit connector requests
* Improvement: Ingredient Unit Connector Display settings
* Improvement: Reduce the amount of data loaded by the Manage page
* Fix: Preserve multilingual ingredient identity
* Fix: Ingredient groups export on manage page
* Fix: Prevent unauthenticated notice dismissals (thanks to Isuka Sanuj for reporting)
* Fix: List search authorization for non-public lists (thanks to Abdullah Kareem for reporting)
* Fix: Prevent unauthorized access to unpublished recipes for logged in users (thanks to Abdullah Kareem for reporting)
* Fix: Prevent shortcode execution of comment text in the recipe metadata (thanks to Jakub Herman and NomanProdhan for reporting)
* Fix: Prevent unintended shortcode execution in submitted recipes and glossary output
* Fix: Prevent stored XSS in recipe previews by contributors (thanks to Saulo Rafael for reporting)
* Fix: Prevent video modal opening during category search
* Fix: Prevent incorrectly taking over image when a recipe has no parent
* Fix: Prevent print links from opening the wrong recipe when multiple recipes share the same slug
* Fix: Properly minify split frontend JavaScript files

= 10.8.1 =
* Feature: Google Preferred Sources block
* Improvement: Pass along servings to Instacart
* Fix: Recipe modal appearing behind Classic Editor block
* Fix: Instacart invalid servings issue
* Fix: Prevent users from syncing parent posts of recipes they cannot edit

= 10.8.0 =
* Feature: Recipe Analytics shortcode
* Improvement: Sortable Total column on manage page
* Improvement: Edit roundup edit button in sidebar
* Improvement: Better WPML compatibility for custom term fields and roundup blocks
* Fix: Typing lag in import from text field
* Fix: Prevent missing styles when only loading assets when needed
* Fix: Manage page loading issue with 20.000+ recipes
* Fix: Glossary terms tooltip when using faded ingredient notes

= 10.7.1 =
* Improvement: Automatically adapt ingredient connectors like "de" and "di" before vowel sounds
* Fix: Connector spacing in ingredient table style layout
* Fix: Prevent potential error when trying to edit empty Roundup Lists
* Fix: Multilingual plugin template translation

= 10.7.0 =
* Feature: Optional ingredient connectors
* Improvement: Split assets for better performance
* Improvement: Cache recipe metadata to improve page speed
* Improvement: Setting lookup performance
* Improvement: Click listener performance
* Improvement: Cache modal margin for slight performance gain
* Improvement: Manage page loading speeds when showing many rows
* Improvement: Importing ratings from WPZOOM
* Improvement: Easily add items from other roundup lists to a new list
* Improvement: Edit recipes while editing a roundup list
* Fix: Prevent screenreader text from showing in Google snippets
* Fix: Potential PHP 8.4 error when converting legacy data
* Fix: Error on manage page for older recipes in different format
* Fix: Prevent recipe previews from getting cached
* Fix: Make sure print button shows up in template editor when previewing with demo recipe
* Fix: WPML Recipe language when translating parent post
* Fix: Prevent the Heroic Table of Contents plugin from breaking our blocks

= 10.6.1 =
* Fix: Prevent ingredient border issue in some themes
* Fix: Prevent losing parent post when a duplicate post gets deleted

= 10.6.0 =
* Feature: Condition based on rating count
* Feature: Type based recipe placeholder
* Improvement: Setting to combine multiple ItemList metadata outputs
* Improvement: Setting to disable printing or restrict access
* Improvement: Bulk restore option on the Trash Manage page
* Improvement: Divi 5 compatibility for recipes created in the classic editor
* Improvement: Setting to display serving size as fractions
* Fix: CSV Export for nutrients in database table
* Fix: PHP 8.5 deprecation warning
* Fix: Searching recipes in Template Editor dropdown
* Fix: Terms filter on manage page when there are lots of terms
* Fix: Editing roundup lists when included items got deleted

= 10.5.0 =
* Feature: Cookpal integration
* Feature: Tracking of individual changes on the settings page
* Feature: New icon picker modal for the template editor
* Feature: Track ideas for new recipes on Manage page
* Feature: Parent post name placeholder
* Feature: Sync taxonomy term tool for multilingual plugins
* Improvement: Automatically replace Divi 4 recipe module with Divi 5 one
* Improvement: Extra icons for the template editor
* Improvement: Track settings changes in changelog
* Improved: Keep context when using search on settings page
* Fix: Include referrer in YouTube data API request
* Fix: "Remove Links" setting affecting print credit
* Fix: Video poster image not looking correct in Cook Mode Modal

= 10.4.0 =
* Feature: Add optional tips in between instruction steps
* Feature: Undo/Redo history for the recipe edit modal
* Feature: Undo/Redo history for the Template Editor
* Feature: My Shopping Help integration
* Feature: Export to CSV for Manage page datatables
* Feature: Tip shortcode with easy way to add tips to the recipe notes section
* Feature: Setting to expose post type to other plugins
* Feature: Download Recipe Interactions Report to CSV
* Feature: Any or none option for taxonomy conditions
* Feature: Hubbub Action Buttons block in Template Editor
* Improvement: Support Hubbub Save This compact attribute
* Improvement: Support importing additional time and new tags system for Tasty Recipes
* Improvement: Show recipe templates used in template editor overview
* Fix: Part of dropdown could get hidden in Template Editor
* Fix: Smaller & Larger buttons on print page in combination with some templates
* Fix: Plural/singular for split ingredients
* Fix: Fractions incorrect for split ingredient preview when editing
* Fix: Setting alternative image for roundup item in classic editor
* Fix: Prevent admin modal performance issues when a site has many category terms
* Fix: Recipe updated attribute triggering autosave unnecessarily

= 10.3.4 =
* Fix: Resolved Instacart 400 error caused by strict servings validation

= 10.3.3 =
* Fix: Hardened Instacart link caching

= 10.3.2 =
* Fix: Split amounts when using decimals
* Fix: Using fractions for split amounts

= 10.3.1 =
* Fix: Prevent modal flash after creating new recipe
* Fix: Inline version of first ingredient not always displaying

= 10.3.0 =
* Feature: Split amounts for inline and associated ingredients
* Feature: New "Add Blocks" interface for the template editor
* Feature: Drag and drop blocks in the template editor
* Feature: Set custom author bio
* Feature: Easily add recipe to post after creating on Manage or Dashboard page
* Improvement: Deeplink navigation for the template editor
* Improvement: Collapsible sidebar for the template editor
* Improvement: Ability to create blank templates in the template editor
* Improvement: Different Vimeo embed codes for video metadata
* Fix: Recipe counter in block editor preview
* Fix: Make sure only recipes show up in the backend selection when the current user can read those recipes
* Fix: Prevent missing name when editing roundup lists
* Fix: Do not change og:type in Yoast SEO
* Fix: Popup modal background disappearing in some themes

= 10.2.4 =
* Fix: Instruction image preview not showing immediately
* Fix: Potential misuse of roundup shortcode by contributors
* Fix: Print link missing forward slash in some edge cases

= 10.2.3 =
* Fix: Jump to section breaking in some themes
* Fix: Permissions check to retrieve post summary by authors

= 10.2.2 =
* Feature: Select blocks to edit by clicking on them in the Template Editor
* Feature: Search functionality on the settings page
* Fix: Gap in modal toolbar when editing rich text
* Fix: Prevent closing condition shortcode from being removed in the template editor
* Fix: Some missing translations
* Fix: Lag when typing in Rich Editor

= 10.2.1 =
* Improvement: Setting current language for new recipes and terms in Polylang
* Improvement: Suggestions toolbar performance
* Improvement: Block Editor iFrame compatibility
* Fix: Lag when typing in Rich Editor

= 10.2.0 =
* Feature: Divi 5 recipe module
* Feature: Show warning if ingredients or servings change and a nutrition change might be needed
* Feature: Export and import settings tool
* Feature: Export and import templates tool
* Feature: Bulk add for categories when editing a recipe
* Feature: Tumblr and Mastodon share buttons
* Feature: Image size column on Manage page
* Improvement: Toolbar buttons for adding headers when creating a roundup list
* Improvement: Expose parent post ID as easily accessible custom field in the REST API
* Improvement: Auto focus on dropdown in recipe selection modal
* Fix: Improved counter for recipe roundup items
* Fix: Automatically replacing Tasty Elementor widget after import
* Fix: Do not import images captions as text during Tasty import
* Fix: Prevent empty instruction steps when importing Tasty instruction images

= 10.1.1 =
* Feature: Sync Recipe Language tool for multilingual plugins
* Fix: Make sure correct recipe language is shown on manage page
* Fix: Inline container blocks styling
* Fix: Prevent PHP error when sanitizing HTML if incorrect type is passed

= 10.1.0 =
* Feature: Bulk add recipes to roundup lists
* Feature: Collapsible icon in section headers
* Improvement: Total count for taxonomy terms on manage page
* Improvement: Extra icons for the template editor
* Improvement: More header styling options in the template editor
* Improvement: Names and grouping of template editor properties
* Improvement: Use JS for container size conditions to prevent styling compatibility problems
* Improvement: Optional QR Code toggle for the print page
* Improvement: Set noopener for external roundup links
* Improvement: Setting to exclude specific actions from being tracked by local analytics
* Fix: Make sure to wp_slash when updating the post content
* Fix: Automatically remove empty link tags from rich text
* Fix: Prevent pasted in block markup from messing up recipe notes
* Fix: Only load Instacart font when integration is enabled
* Fix: Parent post not linking correctly with some revision plugins

= 10.0.4 =
* Improvement: Pass along recipe name and slug for Google Analytics events
* Improvement: Use proxy for Instacart API
* Fix: Text Share and FB Messenger Share not showing up together
* Fix: Instruction tab behaviour when adding metadata or associated ingredients
* Fix: ACF compatibility problem

= 10.0.3 =
* Fix: Pointy star setting not automatically changing stars in recipe card
* Fix: Prevent infinite loop when editing Bricks Builder template
* Fix: Prevent WordPress styling from adding borders in some cases
* Fix: Not finding all ratings during import from WP Zoom

= 10.0.2 =
* Fix: wpDiscuz compatibility

= 10.0.1 =
* Improvement: View and filter recipe language on manage page (using WPML or Polylang)
* Fix: Snippets not showing in some themes due to styling conflicts

= 10.0.0 =
* Feature: Meadow Recipe Template
* Feature: Selection of Google Fonts in Template Editor
* Feature: Inline size based breakpoints for container blocks
* Feature: Pills layout style for meta container block
* Feature: Jump to Section shortcode
* Feature: Internal container option for different template blocks
* Feature: Bottom border style option for equipment, ingredient and nutrition lists
* Improvement: Output shortcodes for current recipe in query loop when using shortcode block
* Improvement: Set background and text color for container blocks
* Improvement: Option to include notes with inline or associated ingredients
* Improvement: Rounded stars option for ratings
* Improvement: Toggle switch style for instruction media toggle
* Improvement: Add spacing after headers in Template Editor
* Improvement: More text style options in the Template Editor
* Improvement: Add border radius to instruction images in Template Editor
* Improvement: Row gap option for column container
* Improvement: Optional column gap for grouped nutrition style
* Improvement: Action hooks for the print page
* Improvement: Better Bricks Builder compatibility
* Improvement: Better WPML compatibility
* Fix: Problem with columns on comment admin page with some settings
* Fix: Column container gap forcing column out of bounds
* Fix: Filtering on the changelog manage page

= 9.8.3 =
* Fix: Headers not translated when using default template
* Fix: Print problem with special characters in slug
* Fix: Error when filtering on ratings manage page

= 9.8.2 =
* Fix: Potential styling problems when using special characters in custom CSS

= 9.8.1 =
* Feature: Export analytics to CSV
* Improvement: Prevent Instacart button popup from getting blocked
* Improvement: Extra comment type filter options
* Improvement: Better handling of update notices
* Fix: Potential encoding problem during import from Recipe Card Blocks
* Fix: Grow me button with multiple recipes on the same page
* Fix: Potential misuse of list shortcode by contributors

= 9.8.0 =
* Feature: Non-public recipes shoppable with Instacart
* Feature: Filter by recipe content on Posts overview page
* Feature: Setting to disable URL Hash after jumping
* Feature: Share with WhatsApp button
* Feature: Share on Messenger button (mobile only)
* Feature: Share on Bluesky button
* Improvement: Significantly reduced publicly loaded assets for increased for performance
* Improvement: Handle tooltip sanitization through API to improve performance
* Improvement: X icon for template editor
* Improvement: Optimization plugins compatibility (Jetpack Boost, Perfmatters, SiteGround Optimizer)
* Fix: Incorrect interactions on dashboard around end of year
* Fix: Prevent loading translations too early
* Fix: Compatibility with Thrive Architect for parent post association
* Fix: Ability to dismiss marketing related menu item during sale
* Fix: Some dropdown options not always visible in shortcode generator

= 9.7.2 =
* Fix: Divi trying to load unexisting CSS file

= 9.7.1 =
* Fix: PHP notice when using free plugin with some caching plugins

= 9.7.0 =
* Feature: Output shortcode for current recipe when in the loop
* Feature: WPRM Recipe block for Divi
* Feature: Automatic locking of the recipe parent post
* Improvement: Prevent JavaScript problems caused by caching plugin optimization features
* Improvement: Make sure shortcode filter hook is called when returning empty as well
* Fix: Importing external images from Create Lists
* Fix: Prevent misuse of tooltip by contributors

= 9.6.1 =
* Feature: PublishPress Revisions compatibility for parent post association
* Feature: Import ratings from WP-PostRatings plugin
* Improvement: Show and search through notes on the Manage page
* Improvement: Clear cache of parent post when a recipe is saved
* Improvement: Import notes from Cooked plugin
* Fix: "Append Featured Reviews" setting not handled correctly in some cases
* Fix: Prevent PHP notice on print page
* Fix: Prevent unnecessary update of SEO indicator
* Fix: Prevent PHP warning in QR Code library

= 9.6.0 =
* Feature: QR Code block for the template editor
* Feature: Optional QR Code on the print page
* Feature: Preview recipe before saving changes
* Feature: Mark comments as featured or excluded for Recipe Review Metadata
* Feature: Author Bio block for the Template Editor
* Feature: Comment moderation tools
* Feature: Hubbub Pro Save This block in Template Editor
* Feature: Jupiter Integration
* Feature: Modal toolbar suggestions for ingredient units
* Feature: Import comment ratings from WP Zoom
* Feature: Toggle for equipment on the print page
* Feature: Toggle for ingredient images on the print page
* Feature: Change default order of taxonomies
* Feature: Set different template to use when printing from manage page
* Feature: Rating condition for the template editor
* Improvement: Conditional shortcode support for more recipe fields
* Improvement: View and edit recipe from analytics on dashboard
* Improvement: Include comment rating for comments REST API call
* Improvement: Toggle image and nutrition label condition shortcode on print page
* Improvement: Show comment author on ratings manage page
* Improvement: Allow merging of unexpected non-default diet terms
* Improvement: Remember page size of manage page table on reload
* Fix: WPML PHP error when saving recipes as a public post type

= 9.5.3 =
* Fix: Fatal error in settings

= 9.5.2 =
* Fix: Scheduling of recipes when their post type is public

= 9.5.1 =
* Fix: Interpretation of thousands separator when using decimal comma

= 9.5.0 =
* Feature: Shoppable Recipes with Chicory
* Feature: Use image from Hubbub Pro for Pin Recipe button
* Feature: Recipe Interactions Report
* Fix: Prevent rest_invalid_json error when opening a recipe
* Fix: Bulk printing recipes not using correct template
* Fix: Issue printing recipes if no recipe name is set

= 9.4.3 =
* Fix: Print button not always working

= 9.4.2 =
* Improvement: Extra settings related to ratings
* Improvement: Better compatibility with Akismet for ratings

= 9.4.1 =
* Improvement: New rating related settings
* Fix: Prevent memory issue with incorrect template setting

= 9.4.0 =
* Feature: Shoppable Recipes with Walmart powered by eMeals
* Feature: Import recipes from WP Delicious
* Feature: Include reviews in recipe metadata
* Feature: Use recipe slug in print URL
* Feature: Change date when recipe post type is set to public
* Feature: Optionally set pin button to pin any image on the page
* Improvement: Recognize equipment amounts during import from text
* Improvement: Allow text block with only header text set
* Improvement: Better replacement of blocks imported from other plugins
* Improvement: Ability to cache API requests by non-logged in users
* Fix: Editing comment rating stars when editing comments
* Fix: External recipe roundup image pinning setting affecting own posts
* Fix: Assigning parent post when using Site Origin Page Builder
* Fix: Sanitization of recipe roundup credit attribute
* Fix: Prevent Rank Math sitemap generation from timing out

= 9.3.1 =
* Improvement: Consistency of spacing in recipe notes
* Fix: Prevent PHP error when using old versions of Yoast SEO
* Fix: Better matching of YouTube URLs when using query paramaters
* Fix: Importing of deprecated mv_recipe shortcode from Create
* Fix: Prevent long URLs when doing a search on the comments page

= 9.3.0 =
* Feature: Patterns for the Template Editor
* Feature: Expandable block for the Template Editor
* Feature: Layout element blocks for the Template Editor
* Feature: Import ratings from All In One Schema Rich Snippets
* Improvement: Create Recipe link in admin bar
* Improvement: Set Open Graph type to recipe when using Yoast SEO
* Fix: Video metadata not found for some Youtube Shorts URLs
* Fix: Sanitization of video embeds for non-administrators
* Fix: Timeout issues when converting a lot of Create Reviews
* Fix: Make sure all custom API endpoints use a WP_REST_Response object
* Fix: Prevent unstyled submission number in admin bar

= 9.2.1 =
* Fix: Make sure modal color settings work in all environments
* Fix: Error when saving Customizer

= 9.2.0 =
* Feature: Changelog for tracking backend recipe changes with optional email notification
* Improvement: Include rating summary in REST API get recipe call
* Improvement: Allow URL to be used for recipe image when using REST API
* Improvement: Better accessibility for tooltips
* Improvement: Setting to open custom author link in same tab
* Fix: Print going blank in Safari
* Fix: Block validation error when post is saved without changes to the post content
* Fix: Prevent HTML comments from breaking rich editor
* Fix: Allow any user rating if comment rating is not possible
* Fix: Alternative image not working for "other" roundup post
* Fix: Improved authorization for authenticated users to prevent security issues
* Fix: Make sure correct image thumbnail is used when using force size option

= 9.1.2 =
* Fix: Error caused by Yoast SEO suddenly removing constant

= 9.1.1 =
* Fix: Make sure nofollow and new tab attributes import correctly for roundup lists from Create
* Fix: Comment form overflow problem in some themes
* Fix: Prevent potential misuse of tag attribute in shortcodes
* Fix: Prevent potential misuse of icon_color attribute in shortcodes
* Fix: Prevent directory traversal with icon shortcode attribute
* Fix: Only allow script tags in recipe notes when author has unfiltered_html capability
* Fix: Prevent potential misuse of referer header on print pages

= 9.1.0 =
* Feature: Select different image to use for recipe roundup item
* Feature: Shortcode generator without going through template
* Feature: Clone glossary term on manage page
* Feature: Setting to disable display of days for recipe times
* Improvement: Allow the use of / in recipe slug setting
* Improvement: Prevent images from being clickable in Gutenberg Preview
* Improvement: Settings for default nofollow or newtab for roundup items
* Fix: Loading of HTML code in the rich text editor
* Fix: Quotes when adding inline ingredients
* Fix: "Only show published posts" for regular posts roundup item
* Fix: Glossary term tooltip breaking ingredients into multiple lines
* Fix: Prevent PHP warning on some print pages
* Fix: Searching by date on manage pages
* Fix: HTML and shortcodes in Roundup List text field
* Fix: Only track approved comments in analytics feature
* Fix: No Pin setting for external roundup items not always working
* Other: Remove everything related to "My Emissions" because of shut down

= 9.0.1 =
* Fix: Template properties not editable when cloning default template

= 9.0.0 =
* Feature: Easier Roundup List management
* Feature: New Roundup Item template
* Feature: Import Roundup Lists from MV Create Lists
* Feature: Internal link to non-recipe posts in roundup list
* Feature: Photo Credit field for recipe roundup items
* Feature: Taxonomy term conditions for Template Editor
* Feature: Ability to force image to a specific size in the Template Editor
* Improvement: Overview of "Add Blocks" in Template Editor
* Improvement: Access Template Editor through menu
* Improvement: Trim video embed code to make sure embed URLs show up
* Fix: Adding inline ingredients that use the [adjustable] shortcode
* Fix: Incorrect CSS
* Fix: Recipe roundup admin modal scroll problem
* Fix: Elementor not always associating correct parent post
* Fix: Prevent admin CSS from changing comment rating stars when logged in with admin bar feature

= Earlier versions =
For earlier versions, please refer to [our full changelog](https://help.bootstrapped.ventures/article/124-wp-recipe-maker-changelog).

== Upgrade notice ==

= 20.0.0 =
Existing recipes carry over. Update Free and any paid add-on together to 20.0.0. Analytics now honors Days to Keep even with tracking off. If records are already overdue at the first check with tracking off, cleanup pauses for one month while it stays off. Choose Unlimited to keep all records.

= 10.9.3 =
Security fixes for tooltips and membership restrictions, plus print page and PublishPress Revisions fixes.

= 10.9.2 =
Security fixes for password-protected recipes and Custom Fields edits, plus several bug fixes.

= 10.9.1 =
Fix WordPress 7 template imports, template saving, unexpected unsaved settings changes, and stale recipe editor suggestions.

= 10.9.0 =
Some great new features and improvements

= 10.8.5 =
Fix empty recipe cards on public posts and split ingredient names, and add a recipe status sync tool.

= 10.8.4 =
Update to prevent unpublished recipe card issues

= 10.8.3 =
Prevent metadata issue when using inline ingredients

= 10.8.2 =
Improvements, security hardening and bug fixes

= 10.8.1 =
Some small fixes and improvements

= 10.8.0 =
Some great new features and improvements

= 10.7.1 =
Some small fixes

= 10.7.0 =
Some great new features and improvements

= 10.6.1 =
Some small fixes

= 10.6.0 =
Some great new features and improvements

= 10.5.0 =
Some great new features and improvements

= 10.4.0 =
Some great new features and improvements

= 10.3.4 =
Prevent Instacart button from breaking

= 10.3.3 =
Prevent unnecessary post meta saves related to Instacart caching

= 10.3.2 =
Some small fixes

= 10.3.1 =
Some small fixes

= 10.3.0 =
Some great new features and improvements

= 10.2.4 =
Some small fixes

= 10.2.3 =
Some small fixes

= 10.2.2 =
Some improvements and fixes

= 10.2.1 =
Some improvements and fixes

= 10.2.0 =
Some great new features and improvements

= 10.1.1 =
Some improvements and fixes

= 10.1.0 =
Some great new features and improvements

= 10.0.4 =
Some improvements and fixes

= 10.0.3 =
Some small fixes

= 10.0.2 =
Update recommended to prevent wpDiscuz compatibility issues

= 10.0.1 =
Prevent some theme compatibility issues

= 10.0.0 =
Some great new features and improvements

= 9.8.3 =
Some small fixes

= 9.8.2 =
Update recommended when using any custom CSS code

= 9.8.1 =
Some improvements and fixes

= 9.8.0 =
Some great new features and improvements

= 9.7.2 =
Update recommended when using Divi

= 9.7.1 =
Fixes a PHP notice

= 9.7.0 =
Some great new features and improvements

= 9.6.1 =
Fixes a few small issues

= 9.6.0 =
Some great new features and improvements

= 9.5.3 =
Prevents fatal error

= 9.5.2 =
Fixes a few small issues

= 9.5.1 =
Fixes a few small issues

= 9.5.0 =
Some great new features and improvements

= 9.4.3 =
Update to fix issues with print button

= 9.4.2 =
Improved compatibility for ratings

= 9.4.1 =
Fixes a potential memory issue

= 9.4.0 =
Some great new features and improvements

= 9.3.1 =
Fixes a few small issues

= 9.3.0 =
Some great new features and improvements

= 9.2.1 =
Fixes a few small issues

= 9.2.0 =
Some great new features and improvements

= 9.1.2 =
Update to prevent issues when using Yoast SEO

= 9.1.1 =
Fixes to prevent potential security issues 

= 9.1.0 =
Some great new features and improvements

= 9.0.1 =
Update to prevent issues with editing templates

= 9.0.0 =
Some great new features and improvements

== External services ==

You can create, publish and display recipes without any of these services. Some optional features contact a service automatically when you use them or when a visitor views a recipe that includes them.

* **Roundups.** When an editor loads link details, Automatic mode tries your server first. If that fails or the editor selects [Microlink](https://microlink.io/), your server sends the link and any configured API key. Choose **Self-hosted only** in Recipe Roundup settings to disable this. [Terms](https://microlink.io/terms) · [Privacy](https://microlink.io/privacy)
* **Recipe templates.** Connecting to [WPRM Kitchen](https://kitchen.wprecipemaker.com/) shares site details, recipe count and an access token. Kitchen can then exchange templates with your site and check installed template versions. If you request personalized designs, Kitchen reads a public recipe page you choose. Our team reviews your request and uses AI to create designs from your preferences. [Privacy](https://kitchen.wprecipemaker.com/privacy)
* **Help and email tips.** The Help page loads [Help Scout](https://www.helpscout.com/company/legal/privacy/) for support, prefilling your name and email, and [Loom](https://www.atlassian.com/legal/privacy-policy) for the tutorial video. When you use Write to support with Include my site details checked, your message includes your site URL, versions, theme, editor and active plugins. Searching Help downloads search data from [Bootstrapped Ventures](https://bootstrapped.ventures/privacy-policy/) and matches your query in your browser. Signing up for the email course sends your email, site URL and consent choice to [Drip](https://www.drip.com/privacy).
* **Recipe videos.** To retrieve video details, your server sends the embedded video URL or ID to its host, such as [YouTube](https://www.youtube.com/t/terms), [Vimeo](https://vimeo.com/legal/privacy) or [Mediavine](https://www.mediavine.com/video-player-terms-of-service/). YouTube Data API lookups are optional and off until an administrator enables them in the recipe editor or Video Metadata settings. If you choose the free service, [Bootstrapped Ventures](https://bootstrapped.ventures/privacy-policy/) receives the video ID, plugin version and server IP address and caches video details for up to six hours. If you select the personal API key option, your server sends the video ID, key and site URL directly to Google instead. You can turn these lookups off in the Video Metadata settings. [Google privacy policy](https://policies.google.com/privacy)
* **Pinning and analytics.** Pin Recipe buttons can load a script from [Pinterest](https://policy.pinterest.com/en/privacy-policy) on page load or, with lazy loading, on hover, focus or touch. Loading the script shares the visitor's IP address with Pinterest. **Link only** skips the script. Enabling Google Analytics tracking sends recipe interactions and identifiers through your site's existing [Google tag](https://policies.google.com/privacy).
* **Shopping buttons.** To create an [Instacart](https://docs.instacart.com/developer_platform_api/guide/terms_and_policies/developer_terms/) link, your site sends the recipe title, image URL, servings and ingredients through [Bootstrapped Ventures](https://bootstrapped.ventures/privacy-policy/), along with your site URL and plugin version.
* **Shopping widgets.** Enabling [Jupiter](https://www.jupiter.shop/privacy) loads its script on public pages. [eMeals/Walmart](https://emeals.com/privacy/), [Chicory](https://chicory.co/product-privacy-policy/) and [SmartWithFood](https://www.smartwithfood.com/general-terms-and-conditions) load their widgets when displayed. Using SmartWithFood passes the recipe name, image, servings and ingredients to its shopping basket.
* **Other integrations.** Buttons for [Grow](https://www.mediavine.com/legal-and-privacy-center/), [CookPal](https://recipetoapp.com/privacy-policy/) and [MyShopping.Help](https://www.myshopping.help/terms-of-service) use the integration already installed on your site. Author photos use your WordPress avatar provider, which may be [Gravatar](https://support.gravatar.com/privacy-and-security/).
* **Going back to version 10.9.** When an administrator opens the "Go back to version 10.9" window and WP Recipe Maker Premium, Pro or Elite is installed, your site asks [Bootstrapped Ventures](https://bootstrapped.ventures/) for the download of that earlier version, and asks again when they confirm. This sends your license key, the edition, the version asked for and your site URL; it is not sent when only the free plugin is installed. In that window the administrator can say why they go back. Only when they pick an answer or type something, and confirm, that answer is sent with the versions of WordPress, PHP and the plugins, the edition and the site language, and an email address only when they tick "You may contact me about this". The site URL and license key are not part of that answer; the shop uses your server's IP address to limit how many answers one sender can leave and does not store it with the answer. The `wprm_go_back_reason_url` filter removes the question (return an empty string) or sends the answers to another https address. [Privacy](https://bootstrapped.ventures/privacy-policy/)
