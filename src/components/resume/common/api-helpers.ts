import type { AxiosResponse } from "axios";

// Only the admin saves anything: load axios on first use so visitors don't download it. A failed chunk load is
// reported like a network error by the same rejection handlers.
const loadAxios = () => import("axios").then((module) => module.default);

type Callback = (response: AxiosResponse<any, any>) => void;

const JSON_HEADERS = { "Content-type": "application/json" };

const ALERT_WINDOW_MS = 3000;
let lastAlertAt = -Infinity;

/** Test hook: forget the last alert time. */
export const resetApiErrorAlerts = () => { lastAlertAt = -Infinity; };

/**
 * Edits are applied to the page before the request finishes, so a failed request must be visible:
 * otherwise a rejected save (400, 403, 429, network error) looks saved until the next reload.
 */
export const reportApiError = (action: string, error: unknown) => {
    const serverMessage = (error as any)?.response?.data?.error;
    const status = (error as any)?.response?.status;
    const detail = typeof serverMessage === 'string' ? serverMessage : status ? `HTTP ${status}` : 'network error';
    console.error(`${action} failed`, error);
    // Leaving edit mode saves every changed item at once: one outage must not stack N blocking alerts.
    const now = Date.now();
    if (now - lastAlertAt < ALERT_WINDOW_MS) return;
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(`${action} failed (${detail}). Reload the page to see the saved state.`);
        lastAlertAt = Date.now();
    }
};

const pendingWrites = new Set<Promise<unknown>>();
let failedWrites = 0;

const reportWriteError = (action: string, error: unknown) => {
    failedWrites++;
    reportApiError(action, error);
};

/** Writes are fire-and-forget for the editors; the page waits for them before it reloads the saved data. */
const track = <T,>(write: Promise<T>): Promise<T> => {
    pendingWrites.add(write);
    const done = () => { pendingWrites.delete(write); };
    write.then(done, done);
    return write;
};

/**
 * Resolves once every create, update, delete and upload started so far (and any they start) has finished, with the
 * number of those writes that failed after this call (a failed write is already reported to the admin).
 */
export const whenWritesSettled = async (): Promise<number> => {
    const failedBefore = failedWrites;
    while (pendingWrites.size) await Promise.allSettled([...pendingWrites]);
    return failedWrites - failedBefore;
};

export const compCreate = (component: string, urlPath: string, data: any, callback: Callback = () => {}) =>
    track(
    loadAxios().then((axios) => axios({ url: `/api/${component}/${urlPath}`, method: "post", data, headers: JSON_HEADERS }))
        .then((response) => {
            if (response.status === 201) {
                callback(response);
            }
        }, (error) => reportWriteError('Create', error)));

export const compGet = (component: string, urlPath: string, compId: any, callback: Callback = () => {}) =>
    loadAxios().then((axios) => axios({ url: `/api/${component}/${urlPath}/${compId}`, method: "get", headers: JSON_HEADERS }))
        .then((response) => {
            if (response.status === 200) {
                callback(response);
            }
        }, (error) => reportApiError('Load', error));

export const compUpdate = (component: string, urlPath: string, data: any, compId: any, callback: Callback = () => {}) =>
    track(
    loadAxios().then((axios) => axios({ url: `/api/${component}/${urlPath}/${compId}`, method: "post", data, headers: JSON_HEADERS }))
        .then(callback, (error) => reportWriteError('Save', error)));

export const compDelete = (component: string, urlPath: string, compId: any, callback: Callback = () => {}) =>
    track(
    loadAxios().then((axios) => axios({ url: `/api/${component}/${urlPath}/${compId}`, method: "delete", headers: JSON_HEADERS }))
        .then((response) => {
            if (response.status === 200) {
                callback(response);
            }
        }, (error) => reportWriteError('Delete', error)));

export const uploadFile = (component: string, urlPath: string, data: any, callback: Callback = () => {}) =>
    track(
    loadAxios().then((axios) => axios.post(`/api/${component}/${urlPath}`, data, { headers: { 'Content-Type': 'multipart/form-data' } }))
        .then((response) => {
            if (response.status === 200) {
                callback(response);
            }
        }, (error) => reportWriteError('Upload', error)));
