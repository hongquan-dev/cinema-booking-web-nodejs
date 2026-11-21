import { useNavigate } from 'react-router-dom';
import AddShowtime from './AddShowtime';

const AddShowtimePage = () => {
    const navigate = useNavigate();

    const handleClose = () => {
        navigate('/admin/showtimes/list');
    };

    return (
        <div className="min-h-screen bg-slate-50 p-8">
            <AddShowtime
                isOpen={true}
                onClose={handleClose}
            />
        </div>
    );
};

export default AddShowtimePage;