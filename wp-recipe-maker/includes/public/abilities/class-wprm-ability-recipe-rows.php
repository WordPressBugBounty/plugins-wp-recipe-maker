<?php
/**
 * Row operations for the update-recipe-rows ability.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 */

/**
 * Row operations for the update-recipe-rows ability.
 *
 * Applies single-row edits to the stored ingredient, instruction and equipment lists.
 * Rows that aren't edited are copied as stored, so data the agent never sees (links,
 * unit conversions, splits, images, references between rows) stays as it is.
 * Everything is validated against one recipe version before anything is saved.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Ability_Recipe_Rows {
	/**
	 * Most operations accepted in one request.
	 *
	 * @since    20.0.0
	 */
	const MAX_OPERATIONS = 100;

	/**
	 * Fields an update can change, by row kind.
	 *
	 * @since    20.0.0
	 */
	const UPDATE_FIELDS = array(
		'ingredient' => array( 'amount', 'unit', 'name', 'notes' ),
		'instruction' => array( 'name', 'text' ),
		'equipment' => array( 'name', 'amount', 'notes' ),
		'ingredient-group' => array( 'name' ),
		'instruction-group' => array( 'name' ),
	);

	/**
	 * Operation keys that every operation can have.
	 *
	 * @since    20.0.0
	 */
	const COMMON_KEYS = array( 'op', 'allow_formatting_loss' );

	/**
	 * Stored row data that is tied to the ingredient itself, as named in linked_data.
	 *
	 * @since    20.0.0
	 */
	const LINKED_DATA = array( 'link', 'unit_conversion', 'product', 'splits' );

	/**
	 * Placeholder for inline ingredient references while step text is converted.
	 *
	 * @since    20.0.0
	 */
	const REFERENCE_TOKEN = "\x01wprm-ref-%d\x01";

	/**
	 * Recipe being edited.
	 *
	 * @var WPRM_Recipe
	 */
	private $recipe;

	/**
	 * Version the operations refer to.
	 *
	 * @var string
	 */
	private $version;

	/**
	 * Group keys in order, for the ingredients and instructions lists.
	 *
	 * @var array
	 */
	private $groups = array(
		'ingredients' => array(),
		'instructions' => array(),
	);

	/**
	 * Equipment row keys in order.
	 *
	 * @var array
	 */
	private $equipment = array();

	/**
	 * Groups and rows by key. Each node has its kind, list, stored data and, for groups, the keys of its rows.
	 *
	 * @var array
	 */
	private $nodes = array();

	/**
	 * Group key of each ingredient and instruction row.
	 *
	 * @var array
	 */
	private $parents = array();

	/**
	 * Node key for each row_id of the expected version.
	 *
	 * @var array
	 */
	private $keys = array();

	/**
	 * Lists that need saving.
	 *
	 * @var array
	 */
	private $changed = array();

	/**
	 * Next free UID by list.
	 *
	 * @var array
	 */
	private $next_uid = array();

	/**
	 * Last key placed after an anchor, so several inserts after one row keep their order.
	 *
	 * @var array
	 */
	private $after_tail = array();

	/**
	 * Report of what changed.
	 *
	 * @var array
	 */
	private $changes = array();
	private $inserted = array();
	private $warnings = array();

	/**
	 * Ingredient keys whose amount, unit or name changed, for references and nutrition.
	 *
	 * @var array
	 */
	private $ingredient_text_changed = array();

	/**
	 * Rows that need a term or unit lookup once everything is validated, by key.
	 *
	 * @var array
	 */
	private $pending_terms = array();

	/**
	 * Whether ingredients were added, removed or changed in a way that affects nutrition.
	 *
	 * @var bool
	 */
	private $ingredients_changed = false;

	/**
	 * Groups whose name an update changed, so a cleared later group isn't mistaken for an older one.
	 *
	 * @var array
	 */
	private $changed_names = array();

	/**
	 * Counter for new node keys.
	 *
	 * @var int
	 */
	private $new_key = 0;

	/**
	 * Prepare the editable lists of a recipe.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe  Recipe as it is stored now.
	 * @param    string      $version Its current version.
	 */
	public function __construct( $recipe, $version ) {
		$this->recipe = $recipe;
		$this->version = $version;

		foreach ( array( 'ingredients', 'instructions' ) as $list ) {
			$this->load_groups( $list );
		}
		$this->load_equipment();
	}

	/**
	 * Input schema for update-recipe-rows.
	 *
	 * @since    20.0.0
	 */
	public static function schema() {
		$text = function( $description, $max_length = 500 ) {
			return WPRM_Ability_Recipe_Input::inline_text_schema( $description, $max_length );
		};
		$row_id = array(
			'type' => 'string',
			'minLength' => 1,
			'maxLength' => 200,
		);

		return array(
			'type' => 'object',
			'properties' => array(
				'id' => array(
					'type' => 'integer',
					'minimum' => 1,
					'description' => __( 'ID of the recipe to change.', 'wp-recipe-maker' ),
				),
				'expected_version' => array(
					'type' => 'string',
					'minLength' => 1,
					'maxLength' => 100,
					'description' => __( 'The version from get-recipe, or from the previous update. Every row_id refers to this version. The update fails with wprm_ability_conflict when the recipe changed since.', 'wp-recipe-maker' ),
				),
				'servings' => array(
					'type' => 'number',
					'minimum' => 0.01,
					'maximum' => 100000,
					'description' => __( 'New base yield, saved together with the operations. To scale a recipe, send the new servings and an update with the new amount for each ingredient you scaled.', 'wp-recipe-maker' ),
				),
				'operations' => array(
					'type' => 'array',
					'minItems' => 1,
					'maxItems' => self::MAX_OPERATIONS,
					'description' => __( 'Changes to make, checked together before anything is saved. Each row is the target of at most one operation, and operations can only refer to rows of expected_version.', 'wp-recipe-maker' ),
					'items' => array(
						'type' => 'object',
						'properties' => array(
							'op' => array(
								'type' => 'string',
								'enum' => array( 'update', 'insert', 'insert_group', 'move', 'delete' ),
								'description' => __( 'update: change fields of a row or group name. insert: add a row. insert_group: add an ingredient or instruction group with rows. move: move a row or group. delete: delete a row, or a group with its rows.', 'wp-recipe-maker' ),
							),
							'row_id' => array_merge( $row_id, array( 'description' => __( 'Row or group to update, move or delete, as get-recipe returns it.', 'wp-recipe-maker' ) ) ),
							'after' => array_merge( $row_id, array( 'description' => __( 'Put the row or group after this one (same kind).', 'wp-recipe-maker' ) ) ),
							'before' => array_merge( $row_id, array( 'description' => __( 'Put the row or group before this one (same kind).', 'wp-recipe-maker' ) ) ),
							'group' => array_merge( $row_id, array( 'description' => __( 'Add the row at the end of this group.', 'wp-recipe-maker' ) ) ),
							'list' => array(
								'type' => 'string',
								'enum' => array( 'ingredients', 'instructions', 'equipment' ),
								'description' => __( 'Add the row at the end of this list. Equipment has no groups, so use list or after/before for it.', 'wp-recipe-maker' ),
							),
							'amount' => $text( __( 'New amount (ingredient or equipment).', 'wp-recipe-maker' ), 100 ),
							'unit' => $text( __( 'New unit (ingredient).', 'wp-recipe-maker' ), 100 ),
							'name' => $text( __( 'New name: of an ingredient, equipment, group or step. Changing an ingredient name may need same_ingredient.', 'wp-recipe-maker' ) ),
							'notes' => $text( __( 'New notes (ingredient or equipment).', 'wp-recipe-maker' ) ),
							'text' => $text( __( 'New step text. Plain text, blank lines separate paragraphs.', 'wp-recipe-maker' ), 5000 ),
							'ingredient' => array_merge( WPRM_Ability_Recipe_Input::ingredient_item_schema(), array( 'description' => __( 'The ingredient to insert.', 'wp-recipe-maker' ) ) ),
							'step' => array_merge( WPRM_Ability_Recipe_Input::step_item_schema( true ), array( 'description' => __( 'The instruction or tip to insert.', 'wp-recipe-maker' ) ) ),
							'equipment' => array_merge( WPRM_Ability_Recipe_Input::equipment_item_schema(), array( 'description' => __( 'The equipment to insert.', 'wp-recipe-maker' ) ) ),
							'kind' => array(
								'type' => 'string',
								'enum' => array( 'ingredients', 'instructions' ),
								'description' => __( 'Kind of group to insert.', 'wp-recipe-maker' ),
							),
							'rows' => array(
								'type' => 'array',
								'maxItems' => 200,
								'description' => __( 'Rows of the new group: ingredients or steps, in the same format as insert.', 'wp-recipe-maker' ),
								'items' => array(
									'type' => array( 'string', 'object' ),
								),
							),
							'same_ingredient' => array(
								'type' => 'boolean',
								'description' => __( 'Needed when renaming an ingredient that has linked_data. true: it is the same ingredient (like fixing a typo), so its link, unit conversion and product stay. false: it is a different ingredient (like swapping butter for olive oil), so those are removed.', 'wp-recipe-maker' ),
							),
							'allow_formatting_loss' => array(
								'type' => 'boolean',
								'description' => __( 'Accept that the fields changed by this operation lose their formatting, like links, bold text or inline temperatures. Only set this after checking with the person, when wprm_ability_formatting_loss said what would be lost.', 'wp-recipe-maker' ),
							),
						),
						'required' => array( 'op' ),
						'additionalProperties' => false,
					),
				),
			),
			'required' => array( 'id', 'expected_version', 'operations' ),
			'additionalProperties' => false,
		);
	}

	/**
	 * Output schema for update-recipe-rows.
	 *
	 * @since    20.0.0
	 */
	public static function output_schema() {
		$nullable_text = array( 'type' => array( 'string', 'null' ) );

		return array(
			'type' => 'object',
			'properties' => array(
				'recipe' => WPRM_Ability_Recipe_Projection::full_schema(),
				'changes' => array(
					'type' => 'array',
					'description' => __( 'What changed, in plain text.', 'wp-recipe-maker' ),
					'items' => array(
						'type' => 'object',
						'properties' => array(
							'operation' => array( 'type' => 'integer' ),
							'op' => array( 'type' => 'string' ),
							'row_id' => array( 'type' => 'string' ),
							'field' => $nullable_text,
							'before' => $nullable_text,
							'after' => $nullable_text,
						),
						'required' => array( 'operation', 'op', 'row_id', 'field', 'before', 'after' ),
						'additionalProperties' => false,
					),
				),
				'inserted' => array(
					'type' => 'array',
					'description' => __( 'The row_id of each inserted row and group, by operation index.', 'wp-recipe-maker' ),
					'items' => array(
						'type' => 'object',
						'properties' => array(
							'operation' => array( 'type' => 'integer' ),
							'row_ids' => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
						),
						'required' => array( 'operation', 'row_ids' ),
						'additionalProperties' => false,
					),
				),
				'warnings' => self::warnings_schema(),
				'live' => array(
					'type' => 'boolean',
					'description' => __( 'Whether the recipe is visible on the site, so the change is too.', 'wp-recipe-maker' ),
				),
				'undo' => WPRM_Ability_Recipe_Revisions::undo_schema(),
			),
			'required' => array( 'recipe', 'changes', 'inserted', 'warnings', 'live', 'undo' ),
			'additionalProperties' => false,
		);
	}

	/**
	 * Schema for warnings in update results.
	 *
	 * @since    20.0.0
	 */
	public static function warnings_schema() {
		return array(
			'type' => 'array',
			'items' => array(
				'type' => 'object',
				'properties' => array(
					'code' => array( 'type' => 'string' ),
					'message' => array( 'type' => 'string' ),
					'row_ids' => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
				),
				'required' => array( 'code', 'message', 'row_ids' ),
				'additionalProperties' => false,
			),
		);
	}

	/**
	 * Get the kinds of data tied to the ingredient of a stored row.
	 *
	 * @since    20.0.0
	 * @param    array $row Stored ingredient row.
	 * @return   array Names from LINKED_DATA.
	 */
	public static function linked_data( $row ) {
		$linked = array();

		if ( ! is_array( $row ) ) {
			return $linked;
		}

		if ( isset( $row['link'] ) && is_array( $row['link'] ) && ( ! empty( $row['link']['url'] ) || ! empty( $row['link']['eafl'] ) ) ) {
			$linked[] = 'link';
		}
		if ( self::has_conversion( $row ) ) {
			$linked[] = 'unit_conversion';
		}
		if ( ( isset( $row['product_amount'] ) && '' !== $row['product_amount'] ) || ! empty( $row['product_item_snapshot'] ) ) {
			$linked[] = 'product';
		}
		if ( ! empty( $row['splits'] ) ) {
			$linked[] = 'splits';
		}

		return $linked;
	}

	/**
	 * Check if a stored ingredient row has a converted amount or unit.
	 *
	 * @since    20.0.0
	 * @param    array $row Stored ingredient row.
	 */
	private static function has_conversion( $row ) {
		if ( ! isset( $row['converted'] ) || ! is_array( $row['converted'] ) ) {
			return false;
		}

		foreach ( $row['converted'] as $conversion ) {
			if ( is_array( $conversion ) && ( ( isset( $conversion['amount'] ) && '' !== (string) $conversion['amount'] ) || ( isset( $conversion['unit'] ) && '' !== (string) $conversion['unit'] ) ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Apply the operations.
	 *
	 * @since    20.0.0
	 * @param    array $operations Validated operations.
	 * @return   true|WP_Error
	 */
	public function apply( $operations ) {
		$resolved = array();
		foreach ( array_values( $operations ) as $index => $operation ) {
			$result = $this->resolve( $index, $operation );
			if ( is_wp_error( $result ) ) {
				return $result;
			}
			$resolved[] = $result;
		}

		$conflict = $this->check_conflicts( $resolved );
		if ( is_wp_error( $conflict ) ) {
			return $conflict;
		}

		foreach ( $resolved as $operation ) {
			$result = $this->run( $operation );
			if ( is_wp_error( $result ) ) {
				return $result;
			}
		}

		// Saving would replace a stored list that can't be read, which might still be repaired by hand.
		foreach ( array_keys( $this->changed ) as $list ) {
			if ( $this->recipe->has_unrecoverable_meta( $list ) ) {
				return WPRM_Abilities::error(
					'wprm_ability_unreadable_field',
					sprintf(
						/* translators: %s: recipe field, like ingredients. */
						__( 'The stored %s of this recipe can\'t be read, so its rows can\'t be edited here. Fix or replace them in the recipe editor. Nothing was changed.', 'wp-recipe-maker' ),
						$list
					),
					409
				);
			}
		}

		$valid = $this->check_result();
		if ( is_wp_error( $valid ) ) {
			return $valid;
		}

		$this->update_references();

		return true;
	}

	/**
	 * Get the stored lists that changed, ready for the saver. Looks up the terms of new and renamed rows.
	 *
	 * @since    20.0.0
	 * @return   array Lists keyed by recipe field: ingredients, instructions and equipment.
	 */
	public function lists_to_save() {
		$this->resolve_terms();

		$save = array();
		foreach ( array( 'ingredients', 'instructions' ) as $list ) {
			if ( isset( $this->changed[ $list ] ) ) {
				$save[ $list ] = $this->build_groups( $list );
			}
		}
		if ( isset( $this->changed['equipment'] ) ) {
			$save['equipment'] = array();
			foreach ( $this->equipment as $key ) {
				$row = $this->nodes[ $key ]['data'];

				// The saver reads the term of every equipment row.
				if ( ! isset( $row['id'] ) ) {
					$row['id'] = 0;
				}
				$save['equipment'][] = $row;
			}
		}

		return $save;
	}

	/**
	 * Check if the operations changed anything that needs saving.
	 *
	 * @since    20.0.0
	 */
	public function has_changes() {
		return (bool) $this->changed;
	}

	/**
	 * Get the report of what changed.
	 *
	 * @since    20.0.0
	 */
	public function report() {
		return array(
			'changes' => $this->changes,
			'inserted' => $this->inserted,
			'warnings' => array_values( $this->warnings ),
			'ingredients_changed' => $this->ingredients_changed,
		);
	}

	/**
	 * Add a warning, merging rows of warnings with the same code.
	 *
	 * @since    20.0.0
	 * @param    string $code    Warning code.
	 * @param    string $message Readable message.
	 * @param    array  $row_ids Rows the warning is about.
	 */
	public function warn( $code, $message, $row_ids = array() ) {
		if ( isset( $this->warnings[ $code ] ) ) {
			$this->warnings[ $code ]['row_ids'] = array_values( array_unique( array_merge( $this->warnings[ $code ]['row_ids'], $row_ids ) ) );
			return;
		}

		$this->warnings[ $code ] = array(
			'code' => $code,
			'message' => $message,
			'row_ids' => array_values( $row_ids ),
		);
	}

	/**
	 * Load the ingredient or instruction groups with their effective UIDs.
	 *
	 * @since    20.0.0
	 * @param    string $list Either ingredients or instructions.
	 */
	private function load_groups( $list ) {
		$items_key = $list;
		$prefix = 'ingredients' === $list ? 'ingredient' : 'instruction';

		$stored = $this->recipe->meta_array( 'wprm_' . $list, $list );
		$groups = self::normalize_groups( $stored, $items_key );

		// Row identifiers come from the stored UIDs, the way get-recipe makes them.
		$uid_counts = WPRM_Ability_Recipe_Projection::count_uids( $groups, $items_key );
		$effective = self::effective_group_uids( $groups, $items_key, 'instructions' === $list );

		foreach ( $groups as $group_index => $group ) {
			$group_key = $list . ':g' . $group_index;
			$rows = $group[ $items_key ];
			unset( $group[ $items_key ] );

			$row_id = WPRM_Ability_Recipe_Projection::row_id( $prefix . '-group', $group, $uid_counts, (string) $group_index, $this->version );
			$group['uid'] = $effective[ $group_index ]['uid'];

			$this->nodes[ $group_key ] = array(
				'kind' => $prefix . '-group',
				'list' => $list,
				'row_id' => $row_id,
				'data' => $group,
				'items' => array(),
				'index' => $group_index,
				'new' => false,
				// Rendering gives a first group without a name no UID of its own.
				'hidden_header' => 0 === $group_index && empty( $group['name'] ),
			);
			$this->keys[ $row_id ] = $group_key;
			$this->groups[ $list ][] = $group_key;

			foreach ( $rows as $index => $row ) {
				$row_key = $list . ':r' . $group_index . '-' . $index;
				$row_id = WPRM_Ability_Recipe_Projection::row_id( $prefix, $row, $uid_counts, $group_index . '-' . $index, $this->version );
				$row['uid'] = $effective[ $group_index ]['rows'][ $index ];

				$this->nodes[ $row_key ] = array(
					'kind' => $prefix,
					'list' => $list,
					'row_id' => $row_id,
					'data' => $row,
					'new' => false,
				);
				$this->keys[ $row_id ] = $row_key;
				$this->nodes[ $group_key ]['items'][] = $row_key;
				$this->parents[ $row_key ] = $group_key;
			}
		}
	}

	/**
	 * Load the equipment with its effective UIDs.
	 *
	 * @since    20.0.0
	 */
	private function load_equipment() {
		$stored = array_values( array_filter( $this->recipe->meta_array( 'wprm_equipment', 'equipment' ), 'is_array' ) );

		$uid_counts = WPRM_Ability_Recipe_Projection::count_uids( array( array( 'uid' => -1, 'items' => $stored ) ), 'items' );
		$effective = self::effective_equipment_uids( $stored );

		// Equipment shows the name of its term, which can differ from the stored name after a rename.
		$shown = array_values( (array) $this->recipe->equipment() );

		foreach ( $stored as $index => $row ) {
			$key = 'equipment:r' . $index;
			$row_id = WPRM_Ability_Recipe_Projection::row_id( 'equipment', $row, $uid_counts, (string) $index, $this->version );
			$row['uid'] = $effective[ $index ];

			$this->nodes[ $key ] = array(
				'kind' => 'equipment',
				'list' => 'equipment',
				'row_id' => $row_id,
				'data' => $row,
				'new' => false,
				'shown_name' => isset( $shown[ $index ]['name'] ) ? (string) $shown[ $index ]['name'] : null,
			);
			$this->keys[ $row_id ] = $key;
			$this->equipment[] = $key;
		}
	}

	/**
	 * Make sure groups and their items are arrays, the way get-recipe reads them.
	 *
	 * @since    20.0.0
	 * @param    array  $groups    Stored groups.
	 * @param    string $items_key Key of the items in each group.
	 */
	private static function normalize_groups( $groups, $items_key ) {
		$normalized = array();

		foreach ( array_values( $groups ) as $group ) {
			if ( ! is_array( $group ) ) {
				continue;
			}

			$items = isset( $group[ $items_key ] ) && is_array( $group[ $items_key ] ) ? $group[ $items_key ] : array();
			$group[ $items_key ] = array_values( array_filter( $items, 'is_array' ) );
			$normalized[] = $group;
		}

		return $normalized;
	}

	/**
	 * Get the UIDs that rendering and the recipe modal use for groups and rows, which fill in
	 * missing UIDs and renumber duplicates by position. Same algorithm as
	 * WPRM_Recipe::ingredients_flat() and WPRM_Recipe::instructions_flat(), so references
	 * between rows keep pointing at the same rows once these UIDs are stored.
	 *
	 * @since    20.0.0
	 * @param    array  $groups       Normalized groups.
	 * @param    string $items_key    Key of the items in each group.
	 * @param    bool   $skip_header  Whether a group header uses up an extra UID, as instructions do.
	 * @return   array By group index: the group UID and the row UIDs.
	 */
	public static function effective_group_uids( $groups, $items_key, $skip_header ) {
		$uid = 0;
		$flat = array();
		$result = array();

		foreach ( $groups as $group_index => $group ) {
			$group_uid = isset( $group['uid'] ) ? $group['uid'] : -1;
			$result[ $group_index ] = array( 'uid' => $group_uid, 'rows' => array() );

			if ( 0 !== $group_index || ( isset( $group['name'] ) && $group['name'] ) ) {
				if ( ! isset( $group['uid'] ) || -1 === $group['uid'] ) {
					$group_uid = $uid;
					$uid++;
				}

				if ( $skip_header ) {
					$uid++;
				}

				$flat[] = array( $group_index, null, $group_uid );
			}

			foreach ( $group[ $items_key ] as $index => $row ) {
				$row_uid = isset( $row['uid'] ) ? $row['uid'] : -1;

				if ( ! isset( $row['uid'] ) || -1 === $row['uid'] ) {
					$row_uid = $uid;
					$uid++;
				}

				$flat[] = array( $group_index, $index, $row_uid );
			}
		}

		// Renumber duplicates after the highest UID, like the recipe getters do.
		$max_uid = $flat ? max( wp_list_pluck( $flat, 2 ) ) : -1;
		$used = array();

		foreach ( $flat as $position => $entry ) {
			while ( in_array( $flat[ $position ][2], $used ) ) { // Loose, like the recipe getters.
				$flat[ $position ][2] = $max_uid + 1;
				$max_uid++;
			}
			$used[] = $flat[ $position ][2];
		}

		foreach ( $flat as $entry ) {
			list( $group_index, $index, $entry_uid ) = $entry;
			$entry_uid = is_numeric( $entry_uid ) ? intval( $entry_uid ) : $entry_uid;

			if ( null === $index ) {
				$result[ $group_index ]['uid'] = $entry_uid;
			} else {
				$result[ $group_index ]['rows'][ $index ] = $entry_uid;
			}
		}

		return $result;
	}

	/**
	 * Get the UIDs that rendering uses for equipment. Same algorithm as WPRM_Recipe::equipment().
	 *
	 * @since    20.0.0
	 * @param    array $rows Stored equipment rows.
	 * @return   array UID by row index.
	 */
	public static function effective_equipment_uids( $rows ) {
		$valid = function( $row ) {
			return isset( $row['uid'] ) && ( is_int( $row['uid'] ) && 0 <= $row['uid'] || is_string( $row['uid'] ) && ctype_digit( $row['uid'] ) );
		};

		$uid = 0;
		foreach ( $rows as $row ) {
			if ( $valid( $row ) ) {
				$uid = max( $uid, intval( $row['uid'] ) + 1 );
			}
		}

		$used = array();
		$result = array();
		foreach ( $rows as $index => $row ) {
			$row_uid = $valid( $row ) ? intval( $row['uid'] ) : -1;
			if ( 0 > $row_uid || in_array( $row_uid, $used, true ) ) {
				$row_uid = $uid++;
			}
			$result[ $index ] = $row_uid;
			$used[] = $row_uid;
		}

		return $result;
	}

	/**
	 * Resolve and check one operation against the expected version.
	 *
	 * @since    20.0.0
	 * @param    int   $index     Operation index.
	 * @param    array $operation Operation input.
	 * @return   array|WP_Error Resolved operation.
	 */
	private function resolve( $index, $operation ) {
		$op = $operation['op'];
		$resolved = array(
			'index' => $index,
			'op' => $op,
			'input' => $operation,
			'target' => null,
			'position' => null,
		);

		$allowed = self::COMMON_KEYS;
		switch ( $op ) {
			case 'update':
				$target = $this->find( $index, $operation, 'row_id' );
				if ( is_wp_error( $target ) ) {
					return $target;
				}
				$kind = $this->nodes[ $target ]['kind'];
				$allowed = array_merge( $allowed, array( 'row_id' ), self::UPDATE_FIELDS[ $kind ] );
				if ( 'ingredient' === $kind ) {
					$allowed[] = 'same_ingredient';
				}
				if ( ! array_intersect( array_keys( $operation ), self::UPDATE_FIELDS[ $kind ] ) ) {
					return self::invalid( $index, sprintf(
						/* translators: %s: comma-separated field names. */
						__( 'Include at least one field to change: %s.', 'wp-recipe-maker' ),
						implode( ', ', self::UPDATE_FIELDS[ $kind ] )
					) );
				}
				$resolved['target'] = $target;
				break;
			case 'delete':
				$target = $this->find( $index, $operation, 'row_id' );
				if ( is_wp_error( $target ) ) {
					return $target;
				}
				$allowed[] = 'row_id';
				$resolved['target'] = $target;
				break;
			case 'move':
				$target = $this->find( $index, $operation, 'row_id' );
				if ( is_wp_error( $target ) ) {
					return $target;
				}
				$allowed = array_merge( $allowed, array( 'row_id', 'after', 'before', 'group', 'list' ) );
				$position = $this->resolve_position( $index, $operation, $this->nodes[ $target ]['kind'] );
				if ( is_wp_error( $position ) ) {
					return $position;
				}
				if ( $position['key'] === $target ) {
					return self::invalid( $index, __( 'A row can\'t be moved next to itself.', 'wp-recipe-maker' ) );
				}
				$resolved['target'] = $target;
				$resolved['position'] = $position;
				break;
			case 'insert':
				$fields = array_values( array_intersect( array( 'ingredient', 'step', 'equipment' ), array_keys( $operation ) ) );
				if ( 1 !== count( $fields ) ) {
					return self::invalid( $index, __( 'An insert needs exactly one of ingredient, step or equipment.', 'wp-recipe-maker' ) );
				}
				$kind = array( 'ingredient' => 'ingredient', 'step' => 'instruction', 'equipment' => 'equipment' )[ $fields[0] ];
				$allowed = array_merge( $allowed, array( 'after', 'before', 'group', 'list', $fields[0] ) );
				$position = $this->resolve_position( $index, $operation, $kind );
				if ( is_wp_error( $position ) ) {
					return $position;
				}
				$resolved['kind'] = $kind;
				$resolved['position'] = $position;
				break;
			case 'insert_group':
				if ( ! isset( $operation['kind'] ) || ! isset( $operation['name'] ) || '' === WPRM_Ability_Recipe_Input::single_line( $operation['name'] ) ) {
					return self::invalid( $index, __( 'insert_group needs a kind and a name.', 'wp-recipe-maker' ) );
				}
				$kind = 'ingredients' === $operation['kind'] ? 'ingredient-group' : 'instruction-group';
				$allowed = array_merge( $allowed, array( 'kind', 'name', 'rows', 'after', 'before' ) );
				$position = null;
				if ( isset( $operation['after'] ) || isset( $operation['before'] ) ) {
					$position = $this->resolve_position( $index, $operation, $kind );
					if ( is_wp_error( $position ) ) {
						return $position;
					}
				}
				$rows = isset( $operation['rows'] ) ? $operation['rows'] : array();
				$row_schema = 'ingredient-group' === $kind ? WPRM_Ability_Recipe_Input::ingredient_item_schema() : WPRM_Ability_Recipe_Input::step_item_schema( true );
				foreach ( $rows as $row_index => $row ) {
					$valid = rest_validate_value_from_schema( $row, $row_schema, 'rows[' . $row_index . ']' );
					if ( is_wp_error( $valid ) ) {
						return self::invalid( $index, $valid->get_error_message() );
					}
				}
				$resolved['kind'] = $kind;
				$resolved['position'] = $position;
				break;
		}

		$extra = array_diff( array_keys( $operation ), $allowed );
		if ( $extra ) {
			return self::invalid( $index, sprintf(
				/* translators: %1$s: operation name, %2$s: comma-separated field names. */
				__( 'A %1$s operation on this kind of row can\'t have: %2$s.', 'wp-recipe-maker' ),
				$op,
				implode( ', ', $extra )
			) );
		}

		return $resolved;
	}

	/**
	 * Find the node a row_id refers to.
	 *
	 * @since    20.0.0
	 * @param    int    $index     Operation index.
	 * @param    array  $operation Operation input.
	 * @param    string $field     Field with the row_id.
	 * @return   string|WP_Error Node key.
	 */
	private function find( $index, $operation, $field ) {
		if ( ! isset( $operation[ $field ] ) ) {
			return self::invalid( $index, sprintf(
				/* translators: %s: field name. */
				__( 'This operation needs %s.', 'wp-recipe-maker' ),
				$field
			) );
		}

		if ( ! isset( $this->keys[ $operation[ $field ] ] ) ) {
			return self::invalid( $index, sprintf(
				/* translators: %s: row identifier. */
				__( 'There is no row %s in this version of the recipe. Use the row_id values from get-recipe for the version you send.', 'wp-recipe-maker' ),
				$operation[ $field ]
			) );
		}

		return $this->keys[ $operation[ $field ] ];
	}

	/**
	 * Resolve where a row or group goes.
	 *
	 * @since    20.0.0
	 * @param    int    $index     Operation index.
	 * @param    array  $operation Operation input.
	 * @param    string $kind      Kind of the row or group that is placed.
	 * @return   array|WP_Error Position type and anchor.
	 */
	private function resolve_position( $index, $operation, $kind ) {
		$given = array_values( array_intersect( array( 'after', 'before', 'group', 'list' ), array_keys( $operation ) ) );
		if ( 1 !== count( $given ) ) {
			return self::invalid( $index, __( 'Give exactly one position: after, before, group or list.', 'wp-recipe-maker' ) );
		}

		$type = $given[0];
		$is_group = '-group' === substr( $kind, -6 );
		$list = self::list_for_kind( $kind );

		if ( 'list' === $type ) {
			if ( $is_group || $operation['list'] !== $list ) {
				return self::invalid( $index, __( 'This list doesn\'t hold this kind of row.', 'wp-recipe-maker' ) );
			}
			return array( 'type' => 'list', 'key' => null, 'list' => $list );
		}

		$anchor = $this->find( $index, $operation, $type );
		if ( is_wp_error( $anchor ) ) {
			return $anchor;
		}
		$anchor_kind = $this->nodes[ $anchor ]['kind'];

		if ( 'group' === $type ) {
			if ( $is_group || 'equipment' === $kind || $anchor_kind !== $kind . '-group' ) {
				return self::invalid( $index, __( 'group must be a group of the same kind as the row.', 'wp-recipe-maker' ) );
			}
		} elseif ( $anchor_kind !== $kind ) {
			return self::invalid( $index, sprintf(
				/* translators: %s: position field, after or before. */
				__( '%s must be a row of the same kind, or a group when placing a group.', 'wp-recipe-maker' ),
				$type
			) );
		}

		return array( 'type' => $type, 'key' => $anchor, 'list' => $list );
	}

	/**
	 * Check that operations don't conflict with each other.
	 *
	 * @since    20.0.0
	 * @param    array $resolved Resolved operations.
	 * @return   true|WP_Error
	 */
	private function check_conflicts( $resolved ) {
		$targets = array();
		$moved_or_deleted = array();
		$deleted_groups = array();

		foreach ( $resolved as $operation ) {
			if ( null === $operation['target'] ) {
				continue;
			}

			$target = $operation['target'];
			if ( isset( $targets[ $target ] ) ) {
				return self::invalid( $operation['index'], sprintf(
					/* translators: %d: index of the other operation. */
					__( 'Operation %d changes the same row already. Combine the changes into one operation.', 'wp-recipe-maker' ),
					$targets[ $target ]
				) );
			}
			$targets[ $target ] = $operation['index'];

			if ( in_array( $operation['op'], array( 'move', 'delete' ), true ) ) {
				$moved_or_deleted[ $target ] = $operation['index'];
			}
			if ( 'delete' === $operation['op'] && isset( $this->nodes[ $target ]['items'] ) ) {
				$deleted_groups[ $target ] = $operation['index'];
			}
		}

		foreach ( $resolved as $operation ) {
			$position_key = $operation['position'] ? $operation['position']['key'] : null;

			if ( $position_key && 'group' !== $operation['position']['type'] && isset( $moved_or_deleted[ $position_key ] ) ) {
				return self::invalid( $operation['index'], sprintf(
					/* translators: %d: index of the other operation. */
					__( 'This operation is positioned next to a row that operation %d moves or deletes. Position it next to another row.', 'wp-recipe-maker' ),
					$moved_or_deleted[ $position_key ]
				) );
			}
			if ( $position_key && 'group' === $operation['position']['type'] && isset( $deleted_groups[ $position_key ] ) ) {
				return self::invalid( $operation['index'], sprintf(
					/* translators: %d: index of the other operation. */
					__( 'This operation adds to a group that operation %d deletes.', 'wp-recipe-maker' ),
					$deleted_groups[ $position_key ]
				) );
			}

			foreach ( array( $operation['target'], $position_key ) as $key ) {
				if ( $key && isset( $this->parents[ $key ] ) && isset( $deleted_groups[ $this->parents[ $key ] ] ) && $deleted_groups[ $this->parents[ $key ] ] !== $operation['index'] ) {
					return self::invalid( $operation['index'], sprintf(
						/* translators: %d: index of the other operation. */
						__( 'This operation refers to a row in a group that operation %d deletes.', 'wp-recipe-maker' ),
						$deleted_groups[ $this->parents[ $key ] ]
					) );
				}
			}
		}

		return true;
	}

	/**
	 * Run one resolved operation.
	 *
	 * @since    20.0.0
	 * @param    array $operation Resolved operation.
	 * @return   true|WP_Error
	 */
	private function run( $operation ) {
		$input = $operation['input'];
		$index = $operation['index'];

		switch ( $operation['op'] ) {
			case 'update':
				return $this->run_update( $index, $operation['target'], $input );
			case 'delete':
				$this->run_delete( $index, $operation['target'] );
				return true;
			case 'move':
				$this->detach( $operation['target'] );
				$this->place( $operation['target'], $operation['position'] );
				$this->changed[ $this->nodes[ $operation['target'] ]['list'] ] = true;
				$this->changes[] = self::change( $index, 'move', $this->nodes[ $operation['target'] ]['row_id'] );
				return true;
			case 'insert':
				$field = array( 'ingredient' => 'ingredient', 'instruction' => 'step', 'equipment' => 'equipment' )[ $operation['kind'] ];
				$key = $this->new_row( $operation['kind'], $input[ $field ] );
				$this->place( $key, $operation['position'] );
				$this->inserted[] = array( 'operation' => $index, 'row_ids' => array( $this->new_row_id( $key ) ) );
				$this->changes[] = self::change( $index, 'insert', $this->new_row_id( $key ), null, null, $this->row_text( $key ) );
				return true;
			case 'insert_group':
				return $this->run_insert_group( $operation );
		}

		return true;
	}

	/**
	 * Update fields of a row or group.
	 *
	 * @since    20.0.0
	 * @param    int    $index Operation index.
	 * @param    string $key   Node key.
	 * @param    array  $input Operation input.
	 * @return   true|WP_Error
	 */
	private function run_update( $index, $key, $input ) {
		$node = $this->nodes[ $key ];
		$kind = $node['kind'];
		$data = $node['data'];
		$allow_loss = ! empty( $input['allow_formatting_loss'] );
		$changed = array();

		foreach ( self::UPDATE_FIELDS[ $kind ] as $field ) {
			if ( ! array_key_exists( $field, $input ) ) {
				continue;
			}

			$stored = isset( $data[ $field ] ) ? (string) $data[ $field ] : '';
			$is_block = 'instruction' === $kind && 'text' === $field;
			$shown = 'equipment' === $kind && 'name' === $field && isset( $node['shown_name'] ) ? $node['shown_name'] : $stored;
			$current = WPRM_Ability_Recipe_Projection::to_plain_text( $shown, $this->recipe );
			$wanted = $is_block ? trim( str_replace( array( "\r\n", "\r" ), "\n", (string) $input[ $field ] ) ) : WPRM_Ability_Recipe_Input::single_line( $input[ $field ] );

			// An unchanged value keeps its stored formatting.
			if ( $wanted === $current || ( $is_block && WPRM_Ability_Recipe_Projection::to_plain_text( WPRM_Ability_Recipe_Input::block_html( $wanted ) ) === $current ) ) {
				continue;
			}

			if ( '' === $wanted && $this->clearing_deletes( $kind, $field, $data ) ) {
				return self::invalid( $index, __( 'This would leave the row empty. Use a delete operation to remove a row.', 'wp-recipe-maker' ) );
			}

			if ( $is_block ) {
				$new = $this->step_text( $index, $stored, $wanted, $allow_loss, $field );
				if ( is_wp_error( $new ) ) {
					return $new;
				}
			} else {
				$lost = self::formatting( $stored );
				if ( $lost && ! $allow_loss ) {
					return self::formatting_loss( $index, $field, $lost );
				}

				// Step names are stored as plain text, everything else as inline HTML.
				$new = 'instruction' === $kind ? sanitize_text_field( WPRM_Ability_Recipe_Input::text_field( $wanted ) ) : WPRM_Ability_Recipe_Input::inline_html( $wanted );
			}

			$data[ $field ] = $new;
			$changed[ $field ] = array( $current, $wanted );
		}

		if ( ! $changed ) {
			return true;
		}

		if ( 'ingredient' === $kind ) {
			$data = $this->update_ingredient_data( $index, $key, $node['data'], $data, $changed, $input );
			if ( is_wp_error( $data ) ) {
				return $data;
			}
		} elseif ( 'equipment' === $kind && isset( $changed['name'] ) ) {
			// Equipment shows the name of its term, so a new name needs its own term.
			$this->pending_terms[ $key ] = true;
		} elseif ( isset( $this->nodes[ $key ]['items'] ) && isset( $changed['name'] ) ) {
			$this->changed_names[ $key ] = true;
		}

		$this->nodes[ $key ]['data'] = $data;
		$this->changed[ $node['list'] ] = true;

		foreach ( $changed as $field => $values ) {
			$this->changes[] = self::change( $index, 'update', $node['row_id'], $field, $values[0], $values[1] );
		}

		return true;
	}

	/**
	 * Check if clearing a field would leave a row that the recipe can't keep.
	 *
	 * @since    20.0.0
	 * @param    string $kind  Row kind.
	 * @param    string $field Field that gets cleared.
	 * @param    array  $data  Stored row.
	 */
	private function clearing_deletes( $kind, $field, $data ) {
		if ( in_array( $kind, array( 'ingredient', 'equipment' ), true ) ) {
			return 'name' === $field;
		}
		if ( 'instruction' === $kind ) {
			$is_tip = isset( $data['type'] ) && 'tip' === $data['type'];
			return 'text' === $field && ( $is_tip || empty( $data['image'] ) );
		}

		return false;
	}

	/**
	 * Get the new stored text of a step, carrying over inline ingredient references when possible.
	 *
	 * @since    20.0.0
	 * @param    int    $index      Operation index.
	 * @param    string $stored     Stored step text.
	 * @param    string $wanted     New plain text.
	 * @param    bool   $allow_loss Whether formatting loss was accepted.
	 * @param    string $field      Field name.
	 * @return   string|WP_Error
	 */
	private function step_text( $index, $stored, $wanted, $allow_loss, $field ) {
		$references = self::find_references( $stored );
		$lost = self::formatting( $stored, true );

		$text = str_replace( "\x01", '', $wanted );

		// References are kept when each one's text occurs exactly once in the new text, without overlapping another.
		$spans = array();
		$mappable = true;
		foreach ( $references as $reference_index => $reference ) {
			if ( '' === $reference['text'] || 1 !== substr_count( $text, $reference['text'] ) ) {
				$mappable = false;
				break;
			}
			$spans[ $reference_index ] = array( strpos( $text, $reference['text'] ), strlen( $reference['text'] ) );
		}
		if ( $mappable ) {
			uasort( $spans, function( $a, $b ) {
				return $a[0] - $b[0];
			} );
			$end = -1;
			foreach ( $spans as $span ) {
				if ( $span[0] < $end ) {
					$mappable = false;
				}
				$end = max( $end, $span[0] + $span[1] );
			}
		}

		if ( $references && ! $mappable ) {
			$lost[] = __( 'inline ingredients', 'wp-recipe-maker' );
		}

		if ( $lost && ! $allow_loss ) {
			return self::formatting_loss( $index, $field, $lost );
		}

		if ( $references && $mappable ) {
			// Replace from the end, so earlier offsets stay valid and placeholders are never searched.
			foreach ( array_reverse( $spans, true ) as $reference_index => $span ) {
				$text = substr_replace( $text, sprintf( self::REFERENCE_TOKEN, $reference_index ), $span[0], $span[1] );
			}
		}

		$html = WPRM_Ability_Recipe_Input::block_html( $text );

		if ( $references && $mappable ) {
			foreach ( $references as $reference_index => $reference ) {
				$html = str_replace( sprintf( self::REFERENCE_TOKEN, $reference_index ), $reference['shortcode'], $html );
			}
		}

		return $html;
	}

	/**
	 * Apply what an ingredient change means for the rest of its stored data.
	 *
	 * @since    20.0.0
	 * @param    int    $index    Operation index.
	 * @param    string $key      Node key.
	 * @param    array  $original Stored row before the change.
	 * @param    array  $data     Row with the new field values.
	 * @param    array  $changed  Changed fields.
	 * @param    array  $input    Operation input.
	 * @return   array|WP_Error Row to store.
	 */
	private function update_ingredient_data( $index, $key, $original, $data, $changed, $input ) {
		$row_id = $this->nodes[ $key ]['row_id'];

		if ( isset( $changed['name'] ) ) {
			$linked = self::linked_data( $original );

			if ( $linked && ! array_key_exists( 'same_ingredient', $input ) ) {
				return WPRM_Abilities::error(
					'wprm_ability_same_ingredient_required',
					sprintf(
						/* translators: %1$d: operation index, %2$s: comma-separated kinds of data. */
						__( 'Operation %1$d renames an ingredient that has data tied to it: %2$s. Send same_ingredient true when it is the same ingredient (like fixing a typo) to keep that data, or false when it is a different ingredient to remove it.', 'wp-recipe-maker' ),
						$index,
						implode( ', ', $linked )
					),
					400
				);
			}

			if ( $linked && false === $input['same_ingredient'] ) {
				if ( in_array( 'splits', $linked, true ) ) {
					return WPRM_Abilities::error(
						'wprm_ability_has_splits',
						sprintf(
							/* translators: %d: operation index. */
							__( 'Operation %d replaces an ingredient that is split over several steps. Removing the split would make each of those steps use all of it. Someone can change it in WordPress, or delete it and insert the new ingredient.', 'wp-recipe-maker' ),
							$index
						),
						409
					);
				}

				unset( $data['link'], $data['converted'], $data['conversion_item_snapshot'], $data['product_amount'], $data['product_item_snapshot'] );
			}

			$this->pending_terms[ $key ] = true;
		}

		if ( isset( $changed['amount'] ) || isset( $changed['unit'] ) ) {
			if ( self::has_conversion( $data ) ) {
				$this->warn( 'unit_conversion_removed', __( 'The amount or unit changed, so the stored unit conversion of these ingredients was removed. Visitors see no converted amount for them until someone converts them again.', 'wp-recipe-maker' ), array( $row_id ) );
			}
			unset( $data['converted'], $data['conversion_item_snapshot'] );

			if ( isset( $data['product_amount'] ) && '' !== $data['product_amount'] ) {
				$this->warn( 'product_amount_check', __( 'These ingredients have a stored product quantity for purchases, which may not fit the new amount or unit. Someone can check it in WordPress.', 'wp-recipe-maker' ), array( $row_id ) );
			}
		}

		if ( isset( $changed['unit'] ) ) {
			$this->pending_terms[ $key ] = true;
		}

		if ( isset( $changed['amount'] ) || isset( $changed['unit'] ) || isset( $changed['name'] ) ) {
			$this->ingredient_text_changed[ $key ] = true;
			$this->ingredients_changed = true;
		}

		return $data;
	}

	/**
	 * Delete a row or a group with its rows.
	 *
	 * @since    20.0.0
	 * @param    int    $index Operation index.
	 * @param    string $key   Node key.
	 */
	private function run_delete( $index, $key ) {
		$node = $this->nodes[ $key ];
		$keys = isset( $node['items'] ) ? array_merge( array( $key ), $node['items'] ) : array( $key );

		foreach ( $keys as $deleted_key ) {
			$this->nodes[ $deleted_key ]['deleted'] = true;
			if ( 'ingredient' === $this->nodes[ $deleted_key ]['kind'] ) {
				$this->ingredients_changed = true;
			}
		}

		$this->detach( $key );
		$this->changed[ $node['list'] ] = true;
		$this->changes[] = self::change( $index, 'delete', $node['row_id'], null, $this->row_text( $key ), null );
	}

	/**
	 * Insert a group with its rows.
	 *
	 * @since    20.0.0
	 * @param    array $operation Resolved operation.
	 * @return   true
	 */
	private function run_insert_group( $operation ) {
		$input = $operation['input'];
		$kind = $operation['kind'];
		$list = self::list_for_kind( $kind );
		$row_kind = substr( $kind, 0, -6 );

		$key = $this->add_node( $kind, array(
			'name' => WPRM_Ability_Recipe_Input::inline_html( $input['name'] ),
			'uid' => $this->allocate_uid( $list ),
		) );
		$this->nodes[ $key ]['items'] = array();

		if ( $operation['position'] ) {
			$this->place( $key, $operation['position'] );
		} else {
			$this->groups[ $list ][] = $key;
		}

		$row_ids = array( $this->new_row_id( $key ) );
		foreach ( isset( $input['rows'] ) ? $input['rows'] : array() as $row ) {
			$row_key = $this->new_row( $row_kind, $row );
			$this->nodes[ $key ]['items'][] = $row_key;
			$this->parents[ $row_key ] = $key;
			$row_ids[] = $this->new_row_id( $row_key );
		}

		$this->changed[ $list ] = true;
		$this->inserted[] = array( 'operation' => $operation['index'], 'row_ids' => $row_ids );
		$this->changes[] = self::change( $operation['index'], 'insert_group', $row_ids[0], null, null, $this->row_text( $key ) );

		return true;
	}

	/**
	 * Create the node of a new row.
	 *
	 * @since    20.0.0
	 * @param    string       $kind Row kind.
	 * @param    string|array $item Validated row input.
	 * @return   string Node key.
	 */
	private function new_row( $kind, $item ) {
		$list = self::list_for_kind( $kind );
		$uid = $this->allocate_uid( $list );

		switch ( $kind ) {
			case 'ingredient':
				$data = array_merge( array( 'uid' => $uid ), WPRM_Ability_Recipe_Input::map_ingredient_item( $item ) );
				$this->ingredients_changed = true;
				break;
			case 'equipment':
				$data = array_merge( array( 'uid' => $uid ), WPRM_Ability_Recipe_Input::map_equipment_item( $item ) );
				break;
			default:
				$step = WPRM_Ability_Recipe_Input::map_step_item( $item );
				$is_tip = isset( $step['type'] ) && 'tip' === $step['type'];

				// The fields the recipe editor stores for a new instruction or tip.
				$data = array(
					'uid' => $uid,
					'name' => '',
					'text' => $step['text'],
				);
				if ( $is_tip ) {
					$data = array_merge( $data, array(
						'type' => 'tip',
						'tip_icon' => '',
						'tip_style' => '',
						'tip_accent' => '',
						'tip_text_color' => '',
						'tip_label' => '',
					) );
				} else {
					$data = array_merge( $data, array(
						'image' => 0,
						'ingredients' => array(),
						'equipment' => array(),
					) );
				}
				$data = apply_filters( 'wprm_recipe_sanitized_instruction', $data, $data, $is_tip );
		}

		$key = $this->add_node( $kind, $data );
		if ( 'instruction' !== $kind ) {
			$this->pending_terms[ $key ] = true;
		}
		$this->changed[ $list ] = true;

		return $key;
	}

	/**
	 * Add a new node.
	 *
	 * @since    20.0.0
	 * @param    string $kind Node kind.
	 * @param    array  $data Stored data.
	 * @return   string Node key.
	 */
	private function add_node( $kind, $data ) {
		$list = self::list_for_kind( $kind );
		$key = $list . ':n' . $this->new_key++;

		$this->nodes[ $key ] = array(
			'kind' => $kind,
			'list' => $list,
			'row_id' => null,
			'data' => $data,
			'new' => true,
		);

		return $key;
	}

	/**
	 * Get the row_id a new row or group gets once it is saved. New UIDs are unique in their list.
	 *
	 * @since    20.0.0
	 * @param    string $key Node key.
	 */
	private function new_row_id( $key ) {
		return $this->nodes[ $key ]['kind'] . '-' . $this->nodes[ $key ]['data']['uid'];
	}

	/**
	 * Get the next unused UID of a list. UIDs that rows refer to are never used again,
	 * also when the row they belonged to was deleted.
	 *
	 * @since    20.0.0
	 * @param    string $list List name.
	 */
	private function allocate_uid( $list ) {
		if ( ! isset( $this->next_uid[ $list ] ) ) {
			$highest = -1;

			foreach ( $this->nodes as $node ) {
				if ( $node['list'] === $list && isset( $node['data']['uid'] ) && is_numeric( $node['data']['uid'] ) ) {
					$highest = max( $highest, intval( $node['data']['uid'] ) );
				}
			}

			if ( 'instructions' !== $list ) {
				foreach ( $this->referenced_uids( 'ingredients' === $list ? 'ingredients' : 'equipment' ) as $uid ) {
					$highest = max( $highest, $uid );
				}
			}

			$this->next_uid[ $list ] = $highest + 1;
		}

		return $this->next_uid[ $list ]++;
	}

	/**
	 * Get every ingredient or equipment UID that instructions refer to, including removed references.
	 *
	 * @since    20.0.0
	 * @param    string $type Either ingredients or equipment.
	 * @return   array UIDs.
	 */
	private function referenced_uids( $type ) {
		$uids = array();

		foreach ( $this->nodes as $node ) {
			if ( 'instruction' !== $node['kind'] ) {
				continue;
			}

			if ( isset( $node['data'][ $type ] ) && is_array( $node['data'][ $type ] ) ) {
				foreach ( $node['data'][ $type ] as $reference ) {
					$uid = explode( ':', (string) $reference )[0];
					if ( ctype_digit( $uid ) ) {
						$uids[] = intval( $uid );
					}
				}
			}

			if ( 'ingredients' === $type && isset( $node['data']['text'] ) ) {
				foreach ( self::find_references( (string) $node['data']['text'] ) as $reference ) {
					if ( null !== $reference['base_uid'] ) {
						$uids[] = $reference['base_uid'];
					}
				}
			}
		}

		return $uids;
	}

	/**
	 * Remove a node from where it is now.
	 *
	 * @since    20.0.0
	 * @param    string $key Node key.
	 */
	private function detach( $key ) {
		$node = $this->nodes[ $key ];

		if ( 'equipment' === $node['kind'] ) {
			$this->equipment = array_values( array_diff( $this->equipment, array( $key ) ) );
		} elseif ( isset( $node['items'] ) ) {
			$this->groups[ $node['list'] ] = array_values( array_diff( $this->groups[ $node['list'] ], array( $key ) ) );
		} else {
			$group = $this->parents[ $key ];
			$this->nodes[ $group ]['items'] = array_values( array_diff( $this->nodes[ $group ]['items'], array( $key ) ) );
			unset( $this->parents[ $key ] );
		}
	}

	/**
	 * Put a node at a position.
	 *
	 * @since    20.0.0
	 * @param    string $key      Node key.
	 * @param    array  $position Resolved position.
	 */
	private function place( $key, $position ) {
		$node = $this->nodes[ $key ];
		$anchor = $position['key'];

		if ( 'list' === $position['type'] ) {
			if ( 'equipment' === $position['list'] ) {
				$this->equipment[] = $key;
				return;
			}

			if ( ! $this->groups[ $position['list'] ] ) {
				// An empty list gets the unnamed first group that every list starts with.
				$group = $this->add_node( 'ingredients' === $position['list'] ? 'ingredient-group' : 'instruction-group', array(
					'name' => '',
					'uid' => -1,
				) );
				$this->nodes[ $group ]['items'] = array();
				$this->nodes[ $group ]['hidden_header'] = true;
				$this->groups[ $position['list'] ][] = $group;
			}

			$groups = $this->groups[ $position['list'] ];
			$group = end( $groups );
			$this->nodes[ $group ]['items'][] = $key;
			$this->parents[ $key ] = $group;
			return;
		}

		if ( 'group' === $position['type'] ) {
			$this->nodes[ $anchor ]['items'][] = $key;
			$this->parents[ $key ] = $anchor;
			return;
		}

		// Several rows placed after one row keep their request order.
		$reference = $anchor;
		if ( 'after' === $position['type'] && isset( $this->after_tail[ $anchor ] ) ) {
			$reference = $this->after_tail[ $anchor ];
		}

		if ( 'equipment' === $node['kind'] ) {
			$this->equipment = self::insert_next_to( $this->equipment, $reference, $key, $position['type'] );
		} elseif ( isset( $node['items'] ) ) {
			$this->groups[ $node['list'] ] = self::insert_next_to( $this->groups[ $node['list'] ], $reference, $key, $position['type'] );
		} else {
			$group = $this->parents[ $reference ];
			$this->nodes[ $group ]['items'] = self::insert_next_to( $this->nodes[ $group ]['items'], $reference, $key, $position['type'] );
			$this->parents[ $key ] = $group;
		}

		if ( 'after' === $position['type'] ) {
			$this->after_tail[ $anchor ] = $key;
		}
	}

	/**
	 * Insert a key before or after another key in a list.
	 *
	 * @since    20.0.0
	 * @param    array  $keys      Keys in order.
	 * @param    string $reference Key to insert next to.
	 * @param    string $key       Key to insert.
	 * @param    string $type      Either before or after.
	 */
	private static function insert_next_to( $keys, $reference, $key, $type ) {
		$position = array_search( $reference, $keys, true );
		$position = false === $position ? count( $keys ) : $position + ( 'after' === $type ? 1 : 0 );
		array_splice( $keys, $position, 0, array( $key ) );

		return $keys;
	}

	/**
	 * Check the lists after all operations.
	 *
	 * @since    20.0.0
	 * @return   true|WP_Error
	 */
	private function check_result() {
		foreach ( array( 'ingredients', 'instructions' ) as $list ) {
			if ( ! isset( $this->changed[ $list ] ) ) {
				continue;
			}

			foreach ( $this->groups[ $list ] as $position => $key ) {
				$node = $this->nodes[ $key ];
				$name = isset( $node['data']['name'] ) ? WPRM_Ability_Recipe_Projection::to_plain_text( $node['data']['name'] ) : '';

				// Only the first group can go without a heading. Older recipes that already have one keep it.
				$was_unnamed_later = ! $node['new'] && 0 < $node['index'] && '' === $name && ! isset( $this->changed_names[ $key ] );
				if ( 0 < $position && '' === $name && ! $was_unnamed_later ) {
					return WPRM_Abilities::error(
						'wprm_ability_invalid_operation',
						__( 'Every group after the first one needs a name. Give the group a name, or move its rows into another group and delete it.', 'wp-recipe-maker' ),
						400
					);
				}

				// A first group that gets a name becomes a heading with a UID. It needs a new one, because
				// rendering would otherwise give it a UID that a row and the references to that row use.
				$is_header = 0 < $position || ! empty( $node['data']['name'] );
				$uid = isset( $node['data']['uid'] ) ? $node['data']['uid'] : -1;
				if ( $is_header && ( ! empty( $node['hidden_header'] ) || ! is_numeric( $uid ) || 0 > intval( $uid ) ) ) {
					$this->nodes[ $key ]['data']['uid'] = $this->allocate_uid( $list );
					$this->nodes[ $key ]['hidden_header'] = false;
				}
			}
		}

		return true;
	}

	/**
	 * Update references in steps to changed and deleted ingredients and equipment.
	 *
	 * @since    20.0.0
	 */
	private function update_references() {
		$texts = array();
		foreach ( array_keys( $this->ingredient_text_changed ) as $key ) {
			if ( empty( $this->nodes[ $key ]['deleted'] ) ) {
				$texts[ intval( $this->nodes[ $key ]['data']['uid'] ) ] = $this->reference_text( $this->nodes[ $key ]['data'] );
			}
		}

		$deleted_ingredients = array();
		$deleted_equipment = array();
		foreach ( $this->nodes as $node ) {
			if ( empty( $node['deleted'] ) || $node['new'] ) {
				continue;
			}
			if ( 'ingredient' === $node['kind'] ) {
				$deleted_ingredients[] = intval( $node['data']['uid'] );
			} elseif ( 'equipment' === $node['kind'] ) {
				$deleted_equipment[] = intval( $node['data']['uid'] );
			}
		}

		if ( ! $texts && ! $deleted_ingredients && ! $deleted_equipment ) {
			return;
		}

		foreach ( $this->nodes as $key => $node ) {
			if ( 'instruction' !== $node['kind'] || ! empty( $node['deleted'] ) ) {
				continue;
			}

			$data = $node['data'];

			if ( isset( $data['text'] ) && ( $texts || $deleted_ingredients ) ) {
				$data['text'] = self::rewrite_references( (string) $data['text'], $texts, $deleted_ingredients );
			}

			if ( $deleted_ingredients && isset( $data['ingredients'] ) && is_array( $data['ingredients'] ) ) {
				$data['ingredients'] = array_values( array_filter( $data['ingredients'], function( $reference ) use ( $deleted_ingredients ) {
					$uid = explode( ':', (string) $reference )[0];
					return ! ( ctype_digit( $uid ) && in_array( intval( $uid ), $deleted_ingredients, true ) );
				} ) );
			}

			if ( $deleted_equipment && isset( $data['equipment'] ) && is_array( $data['equipment'] ) ) {
				$data['equipment'] = array_values( array_filter( $data['equipment'], function( $reference ) use ( $deleted_equipment ) {
					return ! ( is_numeric( $reference ) && in_array( intval( $reference ), $deleted_equipment, true ) );
				} ) );
			}

			if ( $data !== $node['data'] ) {
				$this->nodes[ $key ]['data'] = $data;
				$this->changed['instructions'] = true;
			}
		}
	}

	/**
	 * Get the text an inline ingredient reference shows in the recipe editor: amount, unit and name.
	 *
	 * @since    20.0.0
	 * @param    array $row Stored ingredient row.
	 */
	private function reference_text( $row ) {
		$parts = array();
		foreach ( array( 'amount', 'unit', 'name' ) as $field ) {
			$value = isset( $row[ $field ] ) ? WPRM_Ability_Recipe_Projection::to_plain_text( (string) $row[ $field ] ) : '';
			if ( '' !== $value ) {
				$parts[] = $value;
			}
		}

		return implode( ' ', $parts );
	}

	/**
	 * Find the inline ingredient references in stored text.
	 *
	 * @since    20.0.0
	 * @param    string $text Stored text.
	 * @return   array Each with the full shortcode, its attributes, UID (null for splits) and text.
	 */
	public static function find_references( $text ) {
		$references = array();

		if ( false === strpos( $text, '[wprm-ingredient' ) ) {
			return $references;
		}

		preg_match_all( '/\[wprm-ingredient(\s[^\]]*)?\]/', $text, $matches, PREG_SET_ORDER );
		foreach ( $matches as $match ) {
			$atts = shortcode_parse_atts( isset( $match[1] ) ? $match[1] : '' );
			$atts = is_array( $atts ) ? $atts : array();
			$uid = isset( $atts['uid'] ) ? (string) $atts['uid'] : '';

			$references[] = array(
				'shortcode' => $match[0],
				'atts' => $atts,
				'uid' => ctype_digit( $uid ) ? intval( $uid ) : null,
				'base_uid' => ctype_digit( explode( ':', $uid )[0] ) ? intval( explode( ':', $uid )[0] ) : null,
				'text' => isset( $atts['text'] ) ? html_entity_decode( (string) $atts['text'], ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : '',
			);
		}

		return $references;
	}

	/**
	 * Refresh the text of references to changed ingredients and mark references to deleted ones as removed.
	 *
	 * @since    20.0.0
	 * @param    string $text    Stored text.
	 * @param    array  $texts   New reference text by ingredient UID.
	 * @param    array  $deleted Deleted ingredient UIDs.
	 */
	private static function rewrite_references( $text, $texts, $deleted ) {
		foreach ( self::find_references( $text ) as $reference ) {
			$atts = $reference['atts'];
			$changed = false;

			// Split references show part of the ingredient, so their text is left as it is.
			if ( null !== $reference['uid'] && isset( $texts[ $reference['uid'] ] ) ) {
				$atts['text'] = $texts[ $reference['uid'] ];
				$changed = true;
			}
			if ( null !== $reference['base_uid'] && in_array( $reference['base_uid'], $deleted, true ) && empty( $atts['removed'] ) ) {
				$atts['removed'] = '1';
				$changed = true;
			}

			if ( $changed ) {
				$text = str_replace( $reference['shortcode'], self::build_reference( $atts ), $text );
			}
		}

		return $text;
	}

	/**
	 * Build an inline ingredient shortcode from its attributes, in the format the sanitizer stores.
	 *
	 * @since    20.0.0
	 * @param    array $atts Shortcode attributes.
	 */
	private static function build_reference( $atts ) {
		$shortcode = '[wprm-ingredient';

		foreach ( $atts as $name => $value ) {
			if ( is_int( $name ) ) {
				$shortcode .= ' ' . $value;
				continue;
			}

			$value = str_replace( array( '[', ']' ), array( '&#91;', '&#93;' ), esc_attr( $value ) );
			$shortcode .= ' ' . $name . '="' . $value . '"';
		}

		return $shortcode . ']';
	}

	/**
	 * Look up the terms of new and renamed rows, in the recipe language.
	 *
	 * @since    20.0.0
	 */
	private function resolve_terms() {
		if ( ! $this->pending_terms ) {
			return;
		}

		$language = $this->recipe->language();
		if ( $language ) {
			WPRM_Compatibility::set_new_term_language_context( $language );
		}

		try {
			foreach ( array_keys( $this->pending_terms ) as $key ) {
				if ( ! empty( $this->nodes[ $key ]['deleted'] ) ) {
					continue;
				}

				$data = $this->nodes[ $key ]['data'];

				if ( 'equipment' === $this->nodes[ $key ]['kind'] ) {
					$data['id'] = WPRM_Recipe_Sanitizer::get_equipment_id( $data['name'] );
				} else {
					$data['id'] = WPRM_Recipe_Sanitizer::get_ingredient_id( $data['name'] );

					if ( isset( $data['unit'] ) && '' !== $data['unit'] ) {
						$data['unit_id'] = WPRM_Recipe_Sanitizer::get_ingredient_unit_id( $data['unit'] );
					} else {
						unset( $data['unit_id'] );
					}
				}

				$this->nodes[ $key ]['data'] = $data;
			}
		} finally {
			WPRM_Compatibility::clear_new_term_language_context();
		}

		$this->pending_terms = array();
	}

	/**
	 * Build the stored groups of a list.
	 *
	 * @since    20.0.0
	 * @param    string $list Either ingredients or instructions.
	 */
	private function build_groups( $list ) {
		$groups = array();

		foreach ( $this->groups[ $list ] as $position => $key ) {
			$group = $this->nodes[ $key ]['data'];
			$group[ $list ] = array();

			foreach ( $this->nodes[ $key ]['items'] as $row_key ) {
				$row = $this->nodes[ $row_key ]['data'];

				// The saver reads the term of every ingredient and equipment row.
				if ( 'ingredients' === $list && ! isset( $row['id'] ) ) {
					$row['id'] = 0;
				}
				$group[ $list ][] = $row;
			}

			// An empty first group without a name isn't stored, like the recipe editor does.
			$name = isset( $group['name'] ) ? (string) $group['name'] : '';
			if ( '' === $name && ! $group[ $list ] ) {
				continue;
			}

			$groups[] = $group;
		}

		return $groups;
	}

	/**
	 * Get a short plain text description of a row or group, for the changes report.
	 *
	 * @since    20.0.0
	 * @param    string $key Node key.
	 */
	private function row_text( $key ) {
		$node = $this->nodes[ $key ];
		$data = $node['data'];

		switch ( $node['kind'] ) {
			case 'ingredient':
				return $this->reference_text( $data );
			case 'instruction':
				return WPRM_Ability_Recipe_Projection::to_plain_text( isset( $data['text'] ) ? $data['text'] : '', $this->recipe );
			default:
				return WPRM_Ability_Recipe_Projection::to_plain_text( isset( $data['name'] ) ? $data['name'] : '', $this->recipe );
		}
	}

	/**
	 * Get what formatting a stored value has that plain text would lose.
	 *
	 * @since    20.0.0
	 * @param    string $stored             Stored value.
	 * @param    bool   $ignore_references  Whether inline ingredient references are handled separately.
	 * @return   array Readable names of what would be lost.
	 */
	public static function formatting( $stored, $ignore_references = false ) {
		global $shortcode_tags;

		$lost = array();
		$text = preg_replace( '#</?p\b[^>]*>|<br\s*/?>#i', '', (string) $stored );

		if ( preg_match( '/<a\s/i', $text ) ) {
			$lost[] = __( 'links', 'wp-recipe-maker' );
		}
		if ( preg_match( '/<(strong|b|em|i|u)\b/i', $text ) ) {
			$lost[] = __( 'bold or italic text', 'wp-recipe-maker' );
		}
		if ( preg_match( '/<wprm-/i', $text ) ) {
			$lost[] = __( 'inline recipe elements', 'wp-recipe-maker' );
		}
		if ( ! $lost && preg_match( '/<[a-z]/i', $text ) ) {
			$lost[] = __( 'formatting', 'wp-recipe-maker' );
		}

		$tags = array_unique( array_merge( array_keys( (array) $shortcode_tags ), WPRM_Ability_Recipe_Projection::INLINE_SHORTCODES ) );
		if ( $ignore_references ) {
			$tags = array_diff( $tags, array( 'wprm-ingredient' ) );
		}

		if ( $tags && false !== strpos( $text, '[' ) && preg_match_all( '/' . get_shortcode_regex( array_values( $tags ) ) . '/', $text, $matches ) ) {
			foreach ( array_unique( $matches[2] ) as $tag ) {
				$lost[] = self::shortcode_label( $tag );
			}
		}

		return array_values( array_unique( $lost ) );
	}

	/**
	 * Get a readable name for a shortcode in text.
	 *
	 * @since    20.0.0
	 * @param    string $tag Shortcode tag.
	 */
	private static function shortcode_label( $tag ) {
		switch ( $tag ) {
			case 'wprm-temperature':
				return __( 'inline temperatures', 'wp-recipe-maker' );
			case 'wprm-ingredient':
				return __( 'inline ingredients', 'wp-recipe-maker' );
			case 'timer':
				return __( 'timers', 'wp-recipe-maker' );
			case 'adjustable':
				return __( 'adjustable amounts', 'wp-recipe-maker' );
			case 'wprm-glossary':
				return __( 'glossary terms', 'wp-recipe-maker' );
			default:
				/* translators: %s: shortcode name. */
				return sprintf( __( 'the [%s] shortcode', 'wp-recipe-maker' ), $tag );
		}
	}

	/**
	 * Error for a change that would lose formatting.
	 *
	 * @since    20.0.0
	 * @param    int    $index Operation index.
	 * @param    string $field Field name.
	 * @param    array  $lost  What would be lost.
	 */
	public static function formatting_loss( $index, $field, $lost ) {
		return WPRM_Abilities::error(
			'wprm_ability_formatting_loss',
			sprintf(
				/* translators: %1$s: where the change is, %2$s: field name, %3$s: comma-separated list of what would be lost. */
				__( '%1$s changes %2$s, which has formatting that plain text can\'t keep: %3$s. Tell the person what would be lost. With their agreement, send the change again with allow_formatting_loss, or leave this field for them to edit in WordPress.', 'wp-recipe-maker' ),
				null === $index ? __( 'This update', 'wp-recipe-maker' ) : sprintf(
					/* translators: %d: operation index. */
					__( 'Operation %d', 'wp-recipe-maker' ),
					$index
				),
				$field,
				implode( ', ', $lost )
			),
			409
		);
	}

	/**
	 * Get the list a row kind belongs to.
	 *
	 * @since    20.0.0
	 * @param    string $kind Row or group kind.
	 */
	private static function list_for_kind( $kind ) {
		if ( 0 === strpos( $kind, 'ingredient' ) ) {
			return 'ingredients';
		}

		return 0 === strpos( $kind, 'instruction' ) ? 'instructions' : 'equipment';
	}

	/**
	 * Entry for the changes report.
	 *
	 * @since    20.0.0
	 */
	private static function change( $index, $op, $row_id, $field = null, $before = null, $after = null ) {
		return array(
			'operation' => $index,
			'op' => $op,
			'row_id' => $row_id,
			'field' => $field,
			'before' => $before,
			'after' => $after,
		);
	}

	/**
	 * Error for an operation that can't be applied.
	 *
	 * @since    20.0.0
	 * @param    int    $index   Operation index.
	 * @param    string $message Why.
	 */
	private static function invalid( $index, $message ) {
		return WPRM_Abilities::error(
			'wprm_ability_invalid_operation',
			sprintf(
				/* translators: %1$d: operation index, %2$s: reason. */
				__( 'Operation %1$d: %2$s Nothing was changed.', 'wp-recipe-maker' ),
				$index,
				$message
			),
			400
		);
	}
}
