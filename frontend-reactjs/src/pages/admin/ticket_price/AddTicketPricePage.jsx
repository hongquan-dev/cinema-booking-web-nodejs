import { useNavigate } from 'react-router-dom';
import AddTicketPrice from './AddTicketPrice';

const AddTicketPricePage = () => {
    const navigate = useNavigate();

    const handleClose = () => {
        navigate('/admin/ticket-prices/list');
    };

    return (
        <div className="min-h-screen bg-slate-50 p-8">
            <AddTicketPrice
                isOpen={true}
                onClose={handleClose}
            />
        </div>
    );
};

export default AddTicketPricePage;