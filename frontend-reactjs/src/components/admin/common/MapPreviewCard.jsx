import { MapPin, ExternalLink } from 'lucide-react';

const MapPreviewCard = ({ address, height = "300px", cinemaName }) => {
    
    // Construct the search URL for Google Maps redirection
    const googleMapsSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

    // Construct the embed URL for the iframe preview
    const googleMapsEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(address)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;

    const handleOpenMap = () => {
        if (!address) return;
        window.open(googleMapsSearchUrl, '_blank', 'noopener,noreferrer');
    };

    return (
        <div className="w-full max-w-2xl bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-5">
                {/* Address Header */}
                <div className="flex items-start gap-3 mb-4">
                    <div className="p-2 bg-blue-50 rounded-lg shrink-0">
                        <MapPin size={20} className="text-blue-600" />
                    </div>
                    <div>
                        <h3 className="font-bold text-gray-900 leading-none mb-1">Vị trí rạp phim</h3>
                        <p className="text-sm text-gray-500 line-clamp-2">{cinemaName || "Chưa có tên rạp"}</p>
                    </div>
                </div>

                {/* Map Interactive Area */}
                <div 
                    className="relative group cursor-pointer rounded-lg overflow-hidden border border-gray-200 bg-gray-50 transition-all hover:shadow-md"
                    onClick={handleOpenMap}
                    style={{ height: height }}
                >
                    {/* Invisible overlay to prevent iframe interaction and handle click */}
                    <div className="absolute inset-0 z-20 bg-transparent" />

                    {address ? (
                        <iframe
                            title="map-iframe"
                            width="100%"
                            height="100%"
                            className="border-0 grayscale-[0.1] group-hover:grayscale-0 transition-all duration-500"
                            src={googleMapsEmbedUrl}
                            loading="lazy"
                        />
                    ) : (
                        <div className="flex items-center justify-center h-full text-gray-400">
                            Vui lòng cung cấp địa chỉ
                        </div>
                    )}

                    {/* Hover UI */}
                    <div className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-300 z-30">
                        <div className="bg-white px-5 py-2.5 rounded-full shadow-xl flex items-center gap-2 text-sm font-bold text-blue-600 transform translate-y-2 group-hover:translate-y-0 transition-transform">
                            <ExternalLink size={18} />
                            Xem trên Google Maps
                        </div>
                    </div>
                </div>

                <p className="mt-3 text-[11px] text-gray-400 text-center uppercase tracking-wider font-medium">
                    Nhấp vào bản đồ để nhận chỉ đường
                </p>
            </div>
        </div>
    );
};

export default MapPreviewCard;