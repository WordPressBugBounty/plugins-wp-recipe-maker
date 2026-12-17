import '../../css/admin/tools.scss';
import AjaxWrapper, { reportAjaxFailure } from 'Shared/AjaxWrapper';
import ApiWrapper from 'Shared/ApiWrapper';
import { asSentence, inlineFailureText, parseJson, showRequestFailureDetails } from 'Shared/RequestFailure';
import { confirmDialog } from 'Shared/DialogRequest';
import { formatText } from 'Shared/placeholders';
import { __wprm } from 'Shared/Translations';

let action = false;
let args = {};
let posts = [];
let posts_total = 0;
let reportData = false;
let videoRecipeIds = [];
let scanSettings = {};

/**
 * POST to admin-ajax.php and read the WordPress AJAX envelope, with success or without: these tools
 * read { success: false, data: { redirect, message } } themselves, and send files, so they can't use
 * AjaxWrapper.call(). Anything else (no answer, a login page, a PHP warning before the output) is
 * reported like the wrappers do, or given to options.onFailure, and resolves to false.
 *
 * @param {Object|FormData} body    The fields, or a form with a file.
 * @param {Object}          options Optional. onFailure( failure ).
 * @returns {Promise<Object|false>}
 */
async function postAjax(body, options = {}) {
	const form = body instanceof FormData;
	const action = form ? body.get('action') : body.action;
	let response;

	try {
		response = await fetch(wprm_admin.ajax_url, {
			method: 'POST',
			credentials: 'same-origin',
			headers: form ? {} : { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: form ? body : new URLSearchParams(body).toString(),
		});
	} catch (error) {
		return reportAjaxFailure(action, { error }, options);
	}

	let text = '';
	try {
		text = await response.text();
	} catch (error) {
		return reportAjaxFailure(action, { response, error }, options);
	}

	const parsed = parseJson(text);
	if (response.ok && parsed.ok && parsed.json && 'boolean' === typeof parsed.json.success) {
		return parsed.json;
	}
	return reportAjaxFailure(action, { response, text }, options);
}

const postJSON = (data, options) => postAjax(data, options);
const postFormData = (formData, options) => postAjax(formData, options);

/**
 * Download a file that admin-ajax.php sends as an attachment. A failure, and an answer that is not a
 * file (a login page, "0"), is reported and resolves to false.
 *
 * @param {string} action   The AJAX action.
 * @param {string} fallback File name when the answer doesn't give one.
 * @returns {Promise<boolean>}
 */
async function downloadAjax(action, fallback) {
	const formData = new FormData();
	formData.append('action', action);
	formData.append('security', wprm_admin.nonce);

	let response;
	try {
		response = await fetch(wprm_admin.ajax_url, { method: 'POST', credentials: 'same-origin', body: formData });
	} catch (error) {
		return reportAjaxFailure(action, { error });
	}

	const disposition = response.headers.get('Content-Disposition');
	if (!response.ok || !disposition || !/attachment/i.test(disposition)) {
		let text = '';
		try {
			text = await response.text();
		} catch (error) {
			text = '';
		}
		return reportAjaxFailure(action, { response, text });
	}

	let blob;
	try {
		blob = await response.blob();
	} catch (error) {
		return reportAjaxFailure(action, { response, error });
	}

	const url = window.URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = getFilenameFromHeader(disposition) || fallback;
	document.body.appendChild(link);
	link.click();
	link.remove();
	window.URL.revokeObjectURL(url);
	return true;
}

/**
 * Show a failed request in a tool's own message area: what failed, in the shared notice's words, and
 * "Details", which opens the shared notice with the technical details.
 *
 * @param {Element} target  The message area.
 * @param {Object}  failure Description from onFailure.
 * @param {string}  lead    First words, with %reason%.
 * @param {string}  note    Optional sentence after them.
 * @param {Function} onRetry Optional: a "Try again" button that runs this.
 */
function showFailureIn(target, failure, lead, note = '', onRetry = null) {
	if (!target) {
		return;
	}

	target.textContent = '';
	target.classList.remove('success');
	target.classList.add('error');

	const message = document.createElement('span');
	const first = failure ? formatText(lead, { reason: inlineFailureText(failure).summary }) : lead;
	message.textContent = note ? `${asSentence(first)} ${note} ` : `${first} `;
	target.appendChild(message);

	if ('function' === typeof onRetry) {
		const retry = document.createElement('button');
		retry.type = 'button';
		retry.className = 'button-link';
		retry.textContent = __wprm( 'Try again' );
		retry.addEventListener('click', () => onRetry());
		target.appendChild(retry);
		target.appendChild(document.createTextNode(' '));
	}

	if (failure) {
		const details = document.createElement('button');
		details.type = 'button';
		details.className = 'button-link';
		details.textContent = __wprm( 'Details' );
		details.addEventListener('click', () => showRequestFailureDetails(failure));
		target.appendChild(details);
	}
}

/**
 * A batch tool (every tool on this page but the video refresh) stopped half way: show the report of
 * what was done so far, and say under the progress bar that it stopped, why, and "Try again". The
 * items that were not confirmed done are still in posts, the failed batch among them, so Try again
 * sends that batch again and goes on from there, as running the tool over those items again would.
 *
 * @param {Object|false} failure Description from onFailure, or false for an answer that said it failed.
 * @param {string}       reason  Without a failure: why, like the server's message, or ''.
 * @param {boolean}      restart The run can't be completed: no Try again, the reason says to run it again.
 */
function showToolStopped(failure, reason = '', restart = false) {
	setToolState('stopped');
	render_report();

	let target = document.querySelector('#wprm-tools-stopped');
	if (!target) {
		const finished = document.querySelector('#wprm-tools-finished');
		const parent = finished && finished.parentNode ? finished.parentNode : document.querySelector('.wrap.wprm-tools');
		if (!parent) {
			return;
		}
		target = document.createElement('p');
		target.id = 'wprm-tools-stopped';
		target.className = 'wprm-tools-stopped';
		target.setAttribute('role', 'alert');
		if (finished && finished.parentNode) {
			parent.insertBefore(target, finished);
		} else {
			parent.appendChild(target);
		}
	}

	let lead = __wprm( 'The tool stopped.' );
	if (failure) {
		lead = __wprm( 'The tool stopped: %reason%' );
	} else if (reason) {
		lead = formatText(__wprm( 'The tool stopped: %reason%' ), { reason });
	}

	if (restart) {
		showFailureIn(target, failure, lead);
		if ('health_check' === action) {
			const link = document.createElement('a');
			link.href = window.location.href;
			link.textContent = __wprm( 'Start a new Health Check' );
			target.appendChild(link);
		}
		return;
	}

	showFailureIn(target, failure, lead, __wprm( 'What was done so far is kept. Try again to go on where it stopped.' ), () => {
		// One run at a time: the line goes away until this one stops again.
		target.remove();
		startTool();
	});
}

function setToolState(state) {
	const heading = document.querySelector('#wprm-tools-state');
	if (heading) {
		heading.closest('section').dataset.state = state;
		heading.textContent = heading.dataset[state];
	}
}

// Save once through Settings, before any batches. A batch retry must never change the setting.
function setupScanSettings(start, options) {
	const original = JSON.parse(options.dataset.scanSettings);
	const toggles = options.querySelectorAll('input[data-setting]');
	const label = start.textContent;
	const lock = options.querySelector('#wprm-parent-lock-effect');
	const ratings = options.querySelector('[data-rating-effects]');
	const effects = ratings && JSON.parse(ratings.dataset.ratingEffects);

	const update = () => {
		const changes = {};
		scanSettings = { ...original };
		toggles.forEach((toggle) => {
			const id = toggle.dataset.setting;
			scanSettings[id] = toggle.checked;
			if (toggle.checked !== original[id]) { changes[id] = toggle.checked; }
		});
		if (lock) {
			lock.textContent = scanSettings.parent_post_autolock ? lock.dataset.on : lock.dataset.off;
		}
		if (ratings) {
			const method = scanSettings.features_user_ratings
				? (scanSettings.features_comment_ratings ? effects.both : effects.users)
				: (scanSettings.features_comment_ratings ? effects.comments : effects.none);
			ratings.textContent = method + ' ' + (scanSettings.post_type_comments ? effects.pages : effects.parents);
		}
		start.textContent = Object.keys(changes).length ? options.dataset.saveLabel : label;
		return changes;
	};
	toggles.forEach((toggle) => toggle.addEventListener('change', update));
	update();

	start.addEventListener('click', async () => {
		const changes = update();
		const ids = Object.keys(changes);
		start.disabled = true;
		toggles.forEach((toggle) => { toggle.disabled = true; });
		if (ids.length) {
			const base = {};
			ids.forEach((id) => { base[id] = original[id]; });
			const result = await ApiWrapper.call(options.dataset.saveUrl, 'POST', { changes, base });
			if (!ids.every((id) => result?.written?.[id] === changes[id] && result?.settings?.[id] === changes[id])) {
				options.querySelector('.wprm-tools-save-error').hidden = false;
				return;
			}
		}
		startTool();
	}, { once: true });
}

function startTool(focus = true) {
	if ('refresh_video_metadata' === action) {
		setVideoControlsDisabled(true);
		setVideoMessage('');
		reportData = false;
		document.querySelector('#wprm-tools-report').textContent = '';
	}
	setToolState('running');
	if (focus) { document.querySelector('#wprm-tools-state')?.focus(); }
	update_progress_bar();
	handle_posts();
}

function finishTool() {
	const finished = document.querySelector('#wprm-tools-finished');
	if (!finished) {
		return;
	}
	const result = document.querySelector('#wprm-tools-result') || finished;
	const entries = reportData?.entries || [];
	let warning = false;
	if ('finding_parents' === action && entries.length) {
		warning = true;
		result.textContent = __wprm( 'Finished with warnings. Review the posts below before continuing.' );
	} else if (/^amazon_converting_/.test(action) && entries.length) {
		warning = true;
		result.textContent = __wprm( 'Some equipment could not be converted. Review the details below.' );
	} else if ('sync_parent_status' === action && entries.length && entries.every((entry) => entry.result)) {
		const counts = { updated: 0, unchanged: 0, skipped: 0, failed: 0 };
		entries.forEach(({ result }) => {
			if ('updated' === result) { counts.updated++; }
			else if ('no_changes' === result) { counts.unchanged++; }
			else if ('update_failed' === result) { counts.failed++; }
			else { counts.skipped++; }
		});
		warning = counts.skipped > 0 || counts.failed > 0;
		const repair = document.querySelector('#wprm-tools-repair');
		if (repair) {
			repair.hidden = !entries.some(({ result }) => ['skipped_no_parent', 'skipped_invalid_parent', 'skipped_parent_mismatch'].includes(result));
		}
		result.textContent = formatText(__wprm( 'Updated: %updated% · Unchanged: %unchanged% · Skipped: %skipped% · Failed: %failed%' ), counts);
	} else if ('refresh_video_metadata' === action) {
		warning = entries.some(needsAttention);
	} else if (['sync_recipe_language', 'sync_recipe_term_language'].includes(action) && entries.length) {
		result.textContent = __wprm( 'Processing complete. Review the status of each recipe below.' );
	}
	setToolState(warning ? 'warning' : 'complete');
	finished.style.display = 'block';
}

async function handle_posts() {
	const data = {
		action: 'wprm_' + action,
		security: wprm_admin.nonce,
		posts: JSON.stringify(posts),
		// WP Ultimate Recipe selects one field. PHP expects a nested form value.
		...(args?.field ? { 'args[field]': args.field } : { args }),
	};
	for (const [id, enabled] of Object.entries(scanSettings)) {
		data[id] = enabled ? '1' : '0';
	}

	// A failed request is shown on the page: the video refresh in its own message line, the other
	// tools under the progress bar (showToolStopped()).
	let failure = false;
	const options = { onFailure: (description) => { failure = description; } };
	const video = 'refresh_video_metadata' === action;

	try {
		const out = await postJSON(data, options);

		if (!out || 'object' !== typeof out) {
			// Stop here, with the progress so far on screen.
			if (video) {
				setToolState('stopped');
				showFailureIn(document.querySelector('#wprm-video-tool-message'), failure, __wprm( 'The refresh stopped: %reason%' ), __wprm( 'Check refresh status; some recipes may already be queued.' ));
				setVideoControlsDisabled(false);
			} else {
				showToolStopped(failure);
			}
			return;
		}

		if (out.success) {
			if (!Array.isArray(out.data?.posts_left)) {
				throw new Error('Invalid batch response');
			}
			posts = out.data.posts_left;
			if (out.data && out.data.report) {
				mergeReportData(out.data.report);
			}
			update_progress_bar();
			if (video) { render_report(); }

			if (posts.length > 0) {
				await handle_posts();
			} else {
				render_report();
				if (video) { setVideoControlsDisabled(false); }
				finishTool();
			}
		} else {
			if (video) {
				setToolState('stopped');
				setVideoMessage(out?.data?.message || __wprm( 'Scheduling failed. Check refresh status before trying again.' ));
				setVideoControlsDisabled(false);
				return;
			}
			if (out.data && out.data.redirect) {
				window.location = out.data.redirect;
			} else {
				// The server can say what is left to do (only the final step), or that only a new run can complete it.
				if (out.data && Array.isArray(out.data.posts_left)) {
					posts = out.data.posts_left;
					update_progress_bar();
				}
				showToolStopped(false, out.data && 'string' === typeof out.data.message ? out.data.message : '', !!(out.data && out.data.restart));
			}
		}
	} catch (error) {
		if (video) {
			setToolState('stopped');
			setVideoMessage(__wprm( 'The request did not finish. Check refresh status; some recipes may already be queued.' ));
			setVideoControlsDisabled(false);
		} else {
			showToolStopped(false);
		}
		// eslint-disable-next-line no-console
		console.error('WPRM tools request failed', error);
	}
}

function update_progress_bar() {
	const percentage = posts_total ? (posts_total - posts.length) * 100 / posts_total : 100;
	const progress = document.querySelector('.wprm-tools-progress');
	const bar = document.querySelector('#wprm-tools-progress-bar');
	const label = document.querySelector('#wprm-tools-progress-container .wprm-progress-percentage');
	if (bar && label) {
		bar.style.width = `${percentage}%`;
		progress?.setAttribute('aria-valuenow', percentage.toFixed(1));
		label.textContent = `${Math.floor(percentage)}%`;
	}
}

function getOrCreateReportContainer() {
	let reportContainer = document.querySelector('#wprm-tools-report');
	if (reportContainer) {
		return reportContainer;
	}

	const wrap = document.querySelector('.wrap.wprm-tools');
	if (!wrap) {
		return null;
	}

	reportContainer = document.createElement('div');
	reportContainer.id = 'wprm-tools-report';

	const finished = document.querySelector('#wprm-tools-finished');
	if (finished && finished.parentNode) {
		finished.parentNode.insertBefore(reportContainer, finished.nextSibling);
	} else {
		wrap.appendChild(reportContainer);
	}

	return reportContainer;
}

function normalizeReport(report) {
	if (Array.isArray(report)) {
		return {
			toggle: __wprm( 'Detailed report' ),
			title: '',
			columns: [],
			entries: report,
			json_label: __wprm( 'Full report JSON' ),
		};
	}

	if (!report || 'object' !== typeof report) {
		return false;
	}

	return {
		toggle: report.toggle || __wprm( 'Detailed report' ),
		title: report.title || '',
		summary: report.summary || '',
		columns: Array.isArray(report.columns) ? report.columns : [],
		entries: Array.isArray(report.entries) ? report.entries : [],
		json_label: report.json_label || __wprm( 'Full report JSON' ),
	};
}

function mergeReportData(report) {
	const normalized = normalizeReport(report);
	if (!normalized) {
		return;
	}

	if (!reportData) {
		reportData = normalized;
		return;
	}

	if (normalized.title) {
		reportData.title = normalized.title;
	}

	if (normalized.summary) {
		reportData.summary = normalized.summary;
	}

	if (normalized.toggle) {
		reportData.toggle = normalized.toggle;
	}

	if (normalized.json_label) {
		reportData.json_label = normalized.json_label;
	}

	if (normalized.columns.length) {
		reportData.columns = normalized.columns;
	}

	if ('refresh_video_metadata' === action) {
		const entries = new Map(reportData.entries.map((entry) => [entry.recipe_id, entry]));
		normalized.entries.forEach((entry) => entries.set(entry.recipe_id, entry));
		reportData.entries = Array.from(entries.values());
	} else {
		reportData.entries = reportData.entries.concat(normalized.entries);
	}
}

function stringifyReportValue(value) {
	if (Array.isArray(value)) {
		if (!value.length) {
			return '-';
		}

		const allSimpleValues = value.every((item) => 'object' !== typeof item || null === item);
		return allSimpleValues ? value.join(', ') : JSON.stringify(value);
	}

	if ('object' === typeof value && null !== value) {
		return JSON.stringify(value);
	}

	if (false === value || null === value || 'undefined' === typeof value || '' === value) {
		return '-';
	}

	return `${value}`;
}

function getReportColumns(entries, configuredColumns) {
	if (Array.isArray(configuredColumns) && configuredColumns.length) {
		return configuredColumns.map((column) => {
			if ('string' === typeof column) {
				return {
					key: column,
					label: column,
				};
			}

			return column;
		});
	}

	if (!Array.isArray(entries) || !entries.length || 'object' !== typeof entries[0]) {
		return [];
	}

	return Object.keys(entries[0]).map((key) => ({
		key,
		label: key,
	}));
}

function translateVideoDiagnostic(message) {
	// Diagnostics remain canonical in storage; translate them for the current admin.
	const exception = /^Refresh raised (Exception|RuntimeException|TypeError|Error|ValueError|ErrorException|Throwable)\. Inspect the server error log for this attempt\.$/.exec(message);
	return exception
		? __wprm( 'Refresh raised %s. Inspect the server error log for this attempt.' ).replace( /%(?:1\$)?s/g, exception[1] )
		: __wprm( message );
}

function needsAttention(entry) {
	return 'finding_parents' === action || 'failed' === entry.status || 'update_failed' === entry.result || /^skipped_/.test(entry.result);
}

function renderReportTable(reportContainer, entries, columns) {
	if (!entries.length || !columns.length) {
		return;
	}

	const table = document.createElement('table');
	table.className = 'widefat striped';

	const thead = document.createElement('thead');
	const headRow = document.createElement('tr');
	columns.forEach((column) => {
		const th = document.createElement('th');
		th.scope = 'col';
		th.textContent = column.label || column.key;
		headRow.appendChild(th);
	});
	thead.appendChild(headRow);
	table.appendChild(thead);

	const tbody = document.createElement('tbody');
	entries.forEach((entry) => {
		const row = document.createElement('tr');
		if (needsAttention(entry)) {
			row.className = 'wprm-tools-attention';
		}

		columns.forEach((column) => {
			const td = document.createElement('td');
			td.setAttribute('data-label', column.label || column.key);
			if ('refresh_video_metadata' === action && 'diagnostics' === column.key && Array.isArray(entry.diagnostics)) {
				entry.diagnostics.forEach((diagnostic) => {
					const line = document.createElement('p');
					const date = new Date(diagnostic.attempted_at * 1000).toISOString();
					const codes = [diagnostic.code, diagnostic.http_status && `HTTP ${diagnostic.http_status}`, diagnostic.curl_code && `cURL ${diagnostic.curl_code}`, diagnostic.provider_code].filter(Boolean).join(', ');
					line.textContent = `${date} · ${diagnostic.stage} · ${codes}: ${translateVideoDiagnostic(diagnostic.message)}`;
					td.appendChild(line);
				});
			} else {
				const value = stringifyReportValue(entry[column.key]);
				td.textContent = 'refresh_video_metadata' === action && 'status' === column.key ? __wprm( value ) : value;
			}
			row.appendChild(td);
		});

		tbody.appendChild(row);
	});

	table.appendChild(tbody);
	reportContainer.appendChild(table);
}

function render_report() {
	if (!reportData || !Array.isArray(reportData.entries) || !reportData.entries.length) {
		return;
	}

	const reportContainer = getOrCreateReportContainer();
	if (!reportContainer) {
		return;
	}

	reportContainer.textContent = '';

	const details = document.createElement('details');
	details.open = ['refresh_video_metadata', 'finding_parents', 'sync_recipe_language', 'sync_recipe_term_language'].includes(action)
		|| reportData.entries.some(needsAttention);

	const toggle = document.createElement('summary');
	toggle.textContent = reportData.toggle || __wprm( 'Detailed report' );
	details.appendChild(toggle);

	if (reportData.title) {
		const heading = document.createElement('h3');
		heading.textContent = reportData.title;
		details.appendChild(heading);
	}

	if (reportData.summary) {
		const summary = document.createElement('p');
		summary.textContent = reportData.summary;
		details.appendChild(summary);
	}

	// Keep the full JSON in server order. Surface any rows requiring action first on small screens too.
	const entries = reportData.entries.slice().sort((a, b) => Number(needsAttention(b)) - Number(needsAttention(a)));
	renderReportTable(details, entries, getReportColumns(reportData.entries, reportData.columns));

	const jsonDetails = document.createElement('details');
	const jsonSummary = document.createElement('summary');
	jsonSummary.textContent = reportData.json_label || __wprm( 'Full report JSON' );
	jsonDetails.appendChild(jsonSummary);

	const pre = document.createElement('pre');
	pre.textContent = JSON.stringify(reportData, null, 2);
	jsonDetails.appendChild(pre);
	details.appendChild(jsonDetails);

	reportContainer.appendChild(details);
}

function setVideoMessage(message) {
	const target = document.querySelector('#wprm-video-tool-message');
	if (target) { target.classList.remove('error'); target.textContent = message; }
}

function setVideoControlsDisabled(disabled) {
	document.querySelectorAll('#wprm-video-check-status, #wprm-video-refresh-now button, #wprm-tools-start').forEach((button) => {
		button.disabled = disabled;
	});
}

async function updateVideoReport(mode, recipeIds) {
	setVideoControlsDisabled(true);
	setVideoMessage('now' === mode ? __wprm( 'Refreshing this recipe. Waiting for a saved result…' ) : __wprm( 'Checking saved refresh status…' ));
	let failure = false;
	try {
		let remaining = recipeIds;
		do {
			const out = await postJSON({ action: 'wprm_refresh_video_metadata', security: wprm_admin.nonce, mode, posts: JSON.stringify(remaining) }, { onFailure: (description) => { failure = description; } });
			if (!out) {
				showFailureIn(document.querySelector('#wprm-video-tool-message'), failure, __wprm( 'Could not read refresh status: %reason%' ));
				return;
			}
			if (!out.success) {
				setVideoMessage(out?.data?.message || __wprm( 'Could not read refresh status.' ));
				return;
			}
			mergeReportData(out.data.report);
			render_report();
			remaining = out.data.posts_left;
		} while (remaining.length);
		videoRecipeIds = Array.from(new Set(videoRecipeIds.concat(recipeIds)));
		setVideoMessage(__wprm( 'Status updated. Review the results below.' ));
	} catch (error) {
		setVideoMessage(__wprm( 'The request did not finish. Check refresh status before trying again.' ));
	} finally {
		setVideoControlsDisabled(false);
	}
}

function getFilenameFromHeader(header) {
	if (!header) {
		return null;
	}

	const match = header.match(/filename="?([^"]+)"?/i);
	return match && match[1] ? match[1] : null;
}

document.addEventListener('DOMContentLoaded', () => {
	const search = document.querySelector('.wprm-tools-search');
	if (search) {
		search.hidden = false;
		const input = search.querySelector('input');
		const matches = document.querySelector('#wprm-tools-matches');
		const filter = () => {
			const words = input.value.toLocaleLowerCase().trim().split(/\s+/);
			let count = 0;
			document.querySelectorAll('.wprm-tools-columns section').forEach((section) => {
				const title = section.querySelector('h2').textContent;
				const before = count;
				section.querySelectorAll('.wprm-tools-panel').forEach((panel) => {
					const text = (title + ' ' + panel.textContent).toLocaleLowerCase();
					panel.hidden = !words.every((word) => text.includes(word));
					if (!panel.hidden) { count++; }
				});
				section.hidden = count === before;
			});
			document.querySelectorAll('.wprm-tools-columns > div').forEach((column) => {
				column.hidden = !column.querySelector('section:not([hidden])');
			});
			matches.textContent = !words[0] ? '' : count ? formatText(matches.dataset.count, { count }) : matches.dataset.empty;
		};
		input.addEventListener('input', filter);
		filter();
	}

	// Content-changing tools wait for confirmation on their own page, including direct visits.
	if (typeof window.wprm_tools !== 'undefined') {
		action = wprm_tools.action;
		args = wprm_tools.args;
		posts = wprm_tools.posts;
		posts_total = wprm_tools.posts.length;
		videoRecipeIds = posts.slice();
		reportData = false;
		const start = document.querySelector('#wprm-tools-start');
		const settings = document.querySelector('[data-scan-settings]');
		if (start && settings) {
			setupScanSettings(start, settings);
		} else if (start) {
			// Status checks and a single refresh don't require queuing the whole site first.
			if ('refresh_video_metadata' === action) { setVideoControlsDisabled(false); }
			start.addEventListener('click', () => startTool(), { once: true });
		} else {
			startTool(false);
		}
	}

	document.querySelector('#wprm-video-check-status')?.addEventListener('click', () => updateVideoReport('status', videoRecipeIds));
	document.querySelector('#wprm-video-refresh-now')?.addEventListener('submit', (event) => {
		event.preventDefault();
		const recipeId = Number(document.querySelector('#wprm-video-recipe-id').value);
		if (Number.isSafeInteger(recipeId) && recipeId > 0) { updateVideoReport('now', [recipeId]); }
	});

	// Reset settings
	const resetButton = document.querySelector('#tools_reset_settings');
	if (resetButton) {
		resetButton.addEventListener('click', async (event) => {
			event.preventDefault();

			const reset = await confirmDialog({
				title: __wprm( 'Reset all settings?' ),
				message: __wprm( 'Every setting goes back to its default. This can\'t be undone.' ),
				confirmLabel: __wprm( 'Reset settings' ),
				destructive: true,
			});

			if (reset) {
				resetButton.disabled = true;
				try {
					const data = await AjaxWrapper.call('wprm_reset_settings');
					if (data?.redirect) { window.location = data.redirect; }
				} finally {
					resetButton.disabled = false;
				}
			}
		});
	}

	// Export settings
	const exportButton = document.querySelector('#tools_export_settings');
	if (exportButton) {
		exportButton.addEventListener('click', async (event) => {
			event.preventDefault();
			exportButton.disabled = true;

			// A failure is reported, and nothing is downloaded.
			try {
				await downloadAjax('wprm_export_settings', `wprm-settings-export-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`);
			} finally {
				exportButton.disabled = false;
			}
		});
	}

	// Export templates
	const exportTemplatesButton = document.querySelector('#tools_export_templates');
	if (exportTemplatesButton) {
		exportTemplatesButton.addEventListener('click', async (event) => {
			event.preventDefault();
			exportTemplatesButton.disabled = true;

			// A failure is reported, and nothing is downloaded.
			try {
				await downloadAjax('wprm_export_templates', `wprm-templates-export-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`);
			} finally {
				exportTemplatesButton.disabled = false;
			}
		});
	}

	// Import settings
	const importForm = document.querySelector('#wprm-import-settings-form');
	if (importForm) {
		const importResult = document.querySelector('#wprm-import-settings-result');
		importForm.addEventListener('submit', async (event) => {
			event.preventDefault();

			const fileInput = importForm.querySelector('input[name="wprm_settings_file"]');
			const submitButton = importForm.querySelector('button');

			if (!fileInput || fileInput.files.length === 0) {
				showFailureIn(importResult, false, __wprm( 'Choose a JSON file to import first.' ));
				return;
			}

			if (submitButton) {
				submitButton.disabled = true;
			}

			const formData = new FormData();
			formData.append('action', 'wprm_import_settings');
			formData.append('security', wprm_admin.nonce);
			formData.append('wprm_settings_file', fileInput.files[0]);

			let failure = false;
			try {
				const out = await postFormData(formData, { onFailure: (description) => { failure = description; } });

				if (!out) {
					showFailureIn(importResult, failure, __wprm( 'Couldn\'t import: %reason%' ));
					return;
				}

				const message = out?.data?.message || (out.success ? 'Settings imported successfully.' : 'Import failed.');
				const warnings = Array.isArray(out?.data?.warnings) ? out.data.warnings : [];
				const messageClass = out.success ? 'success' : 'error';

				if (importResult) {
					importResult.textContent = '';
					importResult.classList.remove('error', 'success');
					importResult.classList.add(messageClass);

					const messageSpan = document.createElement('span');
					messageSpan.textContent = message;
					importResult.appendChild(messageSpan);

					if (warnings.length) {
						const warningList = document.createElement('ul');
						warningList.className = 'wprm-import-warning-list';

						warnings.forEach((warning) => {
							const listItem = document.createElement('li');
							listItem.textContent = warning;
							warningList.appendChild(listItem);
						});

						importResult.appendChild(warningList);
					}
				}

				if (out.success) {
					fileInput.value = '';
				}
			} catch (error) {
				if (importResult) {
					importResult.textContent = 'Import failed. Please try again.';
					importResult.classList.remove('success');
					importResult.classList.add('error');
				}
				// eslint-disable-next-line no-console
				console.error('WPRM settings import failed', error);
			} finally {
				if (submitButton) {
					submitButton.disabled = false;
				}
			}
		});
	}

	// Download debug information
	const downloadDebugButton = document.querySelector('#tools_download_debug_info');
	if (downloadDebugButton) {
		downloadDebugButton.addEventListener('click', async (event) => {
			event.preventDefault();
			downloadDebugButton.disabled = true;

			// A failure is reported, and nothing is downloaded.
			try {
				await downloadAjax('wprm_download_debug_info', `wprm-debug-${new Date().toISOString().slice(0, 10)}.json`);
			} finally {
				downloadDebugButton.disabled = false;
			}
		});
	}

	// Import templates
	const importTemplatesForm = document.querySelector('#wprm-import-templates-form');
	if (importTemplatesForm) {
		const importTemplatesResult = document.querySelector('#wprm-import-templates-result');
		importTemplatesForm.addEventListener('submit', async (event) => {
			event.preventDefault();

			const fileInput = importTemplatesForm.querySelector('input[name="wprm_templates_file"]');
			const submitButton = importTemplatesForm.querySelector('button');

			if (!fileInput || fileInput.files.length === 0) {
				showFailureIn(importTemplatesResult, false, __wprm( 'Choose a JSON file to import first.' ));
				return;
			}

			const confirmed = await confirmDialog({
				title: __wprm( 'Import templates?' ),
				message: __wprm( 'Add new templates from this file? Existing templates with matching slugs will be skipped.' ),
				confirmLabel: __wprm( 'Import templates' ),
			});
			if (!confirmed) { return; }
			submitButton.disabled = true;
			fileInput.disabled = true;
			importTemplatesResult.classList.remove('error', 'success');
			importTemplatesResult.textContent = __wprm( 'Importing templates…' );

			const formData = new FormData();
			formData.append('action', 'wprm_import_templates');
			formData.append('security', wprm_admin.nonce);
			formData.append('wprm_templates_file', fileInput.files[0]);

			let failure = false;
			try {
				const out = await postFormData(formData, { onFailure: (description) => { failure = description; } });

				if (!out) {
					showFailureIn(importTemplatesResult, failure, __wprm( 'Couldn\'t import: %reason%' ));
					return;
				}

				const message = out?.data?.message || (out.success ? __wprm( 'Templates imported successfully.' ) : __wprm( 'Import failed.' ));
				const warnings = Array.isArray(out?.data?.warnings) ? out.data.warnings : [];
				const messageClass = out.success ? 'success' : 'error';

				if (importTemplatesResult) {
					importTemplatesResult.textContent = '';
					importTemplatesResult.classList.remove('error', 'success');
					importTemplatesResult.classList.add(messageClass);

					const messageSpan = document.createElement('span');
					messageSpan.textContent = message;
					importTemplatesResult.appendChild(messageSpan);

					if (warnings.length) {
						const warningList = document.createElement('ul');
						warningList.className = 'wprm-import-warning-list';

						warnings.forEach((warning) => {
							const listItem = document.createElement('li');
							listItem.textContent = warning;
							warningList.appendChild(listItem);
						});

						importTemplatesResult.appendChild(warningList);
					}
				}

				if (out.success) {
					fileInput.value = '';
				}
			} catch (error) {
				if (importTemplatesResult) {
					importTemplatesResult.textContent = __wprm( 'Import failed. Please try again.' );
					importTemplatesResult.classList.remove('success');
					importTemplatesResult.classList.add('error');
				}
				// eslint-disable-next-line no-console
				console.error('WPRM templates import failed', error);
			} finally {
				submitButton.disabled = false;
				fileInput.disabled = false;
			}
		});
	}
});
