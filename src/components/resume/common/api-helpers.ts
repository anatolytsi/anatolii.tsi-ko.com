import axios, { AxiosResponse } from "axios";

type Callback = (response: AxiosResponse<any, any>) => void;

const JSON_HEADERS = { "Content-type": "application/json" };

/**
 * Edits are applied to the page before the request finishes, so a failed request must be visible:
 * otherwise a rejected save (400, 403, 429, network error) looks saved until the next reload.
 */
export const reportApiError = (action: string, error: unknown) => {
    const serverMessage = (error as any)?.response?.data?.error;
    const status = (error as any)?.response?.status;
    const detail = typeof serverMessage === 'string' ? serverMessage : status ? `HTTP ${status}` : 'network error';
    console.error(`${action} failed`, error);
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(`${action} failed (${detail}). Reload the page to see the saved state.`);
    }
};

export const compCreate = (component: string, urlPath: string, data: any, callback: Callback = () => {}) =>
    axios({ url: `/api/${component}/${urlPath}`, method: "post", data, headers: JSON_HEADERS })
        .then((response) => {
            if (response.status === 201) {
                callback(response);
            }
        })
        .catch((error) => reportApiError('Create', error));

export const compGet = (component: string, urlPath: string, compId: any, callback: Callback = () => {}) =>
    axios({ url: `/api/${component}/${urlPath}/${compId}`, method: "get", headers: JSON_HEADERS })
        .then((response) => {
            if (response.status === 200) {
                callback(response);
            }
        })
        .catch((error) => reportApiError('Load', error));

export const compUpdate = (component: string, urlPath: string, data: any, compId: any, callback: Callback = () => {}) =>
    axios({ url: `/api/${component}/${urlPath}/${compId}`, method: "post", data, headers: JSON_HEADERS })
        .then(callback)
        .catch((error) => reportApiError('Save', error));

export const compDelete = (component: string, urlPath: string, compId: any, callback: Callback = () => {}) =>
    axios({ url: `/api/${component}/${urlPath}/${compId}`, method: "delete", headers: JSON_HEADERS })
        .then((response) => {
            if (response.status === 200) {
                callback(response);
            }
        })
        .catch((error) => reportApiError('Delete', error));

export const uploadFile = (component: string, urlPath: string, data: any, callback: Callback = () => {}) =>
    axios.post(`/api/${component}/${urlPath}`, data, { headers: { 'Content-Type': 'multipart/form-data' } })
        .then((response) => {
            if (response.status === 200) {
                callback(response);
            }
        })
        .catch((error) => reportApiError('Upload', error));
