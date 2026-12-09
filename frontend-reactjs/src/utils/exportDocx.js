import { saveAs } from 'file-saver';
import { Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle } from 'docx';
import { SeatType } from '../enums/ticketPriceEnums';

const createTicketRow = (label, value) => {
    const noBorder = { style: BorderStyle.NONE };

    return new TableRow({
        children: [
            new TableCell({
                width: { size: 30, type: WidthType.PERCENTAGE },
                borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
                children: [
                    new Paragraph({
                        children: [new TextRun({ text: label, font: "Times New Roman", size: 24 })],
                        spacing: { before: 100, after: 100 },
                    })
                ],
            }),
            new TableCell({
                width: { size: 5, type: WidthType.PERCENTAGE },
                borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
                children: [
                    new Paragraph({
                        children: [new TextRun({ text: ":", font: "Times New Roman", size: 24 })],
                        spacing: { before: 100, after: 100 },
                    })
                ],
            }),
            new TableCell({
                width: { size: 70, type: WidthType.PERCENTAGE },
                borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
                children: [
                    new Paragraph({
                        children: [new TextRun({ text: value || "", font: "Times New Roman", size: 24 })],
                        spacing: { before: 100, after: 100 },
                    })
                ],
            }),
        ],
    });
};

export const generateTicketDocx = async (ticket) => {
    const doc = new Document({
        sections: [{
            properties: {
                page: {
                    margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
                }
            },
            children: [
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 40 },
                    children: [
                        new TextRun({ text: "Trung Tâm Chiếu phim Quốc Gia", font: "Times New Roman", size: 28 }),
                    ],
                }),

                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 40 },
                    children: [
                        new TextRun({ text: "87 Láng Hạ - Ba Đình – Hà Nội", font: "Times New Roman", size: 28 }),
                    ],
                }),

                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 300 },
                    children: [
                        new TextRun({ text: "ĐT: 0865.205.608", font: "Times New Roman", size: 28 }),
                    ],
                }),

                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 50 },
                    children: [
                        new TextRun({ text: "VÉ XEM PHIM", bold: true, font: "Times New Roman", size: 28 }),
                    ],
                }),

                new Table({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    alignment: AlignmentType.CENTER,
                    borders: {
                        top: { style: BorderStyle.NONE },
                        bottom: { style: BorderStyle.NONE },
                        left: { style: BorderStyle.NONE },
                        right: { style: BorderStyle.NONE },
                        insideHorizontal: { style: BorderStyle.NONE },
                        insideVertical: { style: BorderStyle.NONE },
                    },
                    rows: [
                        createTicketRow("Phim", `${ticket.movieName} - T${ticket.ageRating}`),
                        createTicketRow("Mã đơn hàng", ticket.id),
                        createTicketRow("Ngày chiếu", ticket.showDate),
                        createTicketRow("Giờ chiếu", `${ticket.startTime} - ${ticket.endTime}`),
                        createTicketRow("Phòng chiếu", ticket.roomName),
                        createTicketRow("Số vé", String(ticket.tickets.length)),
                        ...ticket.tickets.map((t, i) => createTicketRow(
                            i === 0 ? "Ghế" : "",
                            `${t.seatNumber} - ${SeatType[t.seatType]?.label || t.seatType} - ${t.price}`
                        )),
                        createTicketRow("Tổng tiền", ticket.price),
                    ],
                }),

                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 300 },
                    children: [
                        new TextRun({
                            text: "Cảm ơn quý khách đã lựa chọn rạp chiếu phim của chúng tôi!",
                            italics: true,
                            font: "Times New Roman",
                            size: 20,
                            color: "666666",
                        }),
                    ],
                }),
            ],
        }],
    });

    try {
        const blob = await Packer.toBlob(doc);
        saveAs(blob, `VeXemPhim_MaDonHang_${ticket.id || 'export'}.docx`);
    } catch (err) {
        console.error("Error creating Word file:", err);
    }
};