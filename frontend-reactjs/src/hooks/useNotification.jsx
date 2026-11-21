import React from 'react'
import NotificationDialog from '../components/admin/notification/NotificationDialog';

export default function useNotification() {
    const [options, setOptions] = React.useState(null);

    const notify = (title, message, type) => {
        return new Promise((resolve) => {
            setOptions({ title, message, type, resolve });
        });
    };

    const handleClose = (result) => {
        options.resolve(result);
        setOptions(null);
    };

    const NotificationComponent = options ? (
        <NotificationDialog
            title={options.title}
            message={options.message}
            type={options.type}
            onClose={handleClose}
        />
    ) : null;

    return { notify, NotificationComponent }
}
