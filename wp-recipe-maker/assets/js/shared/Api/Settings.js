const settingEndPoint = wprm_admin.endpoints.setting;
import ApiWrapper from '../ApiWrapper';

export default {
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    save(settings, requestOptions = {}) {
        let data = {
            settings
        };

        return ApiWrapper.call( settingEndPoint, 'POST', data, requestOptions );
    },
};
