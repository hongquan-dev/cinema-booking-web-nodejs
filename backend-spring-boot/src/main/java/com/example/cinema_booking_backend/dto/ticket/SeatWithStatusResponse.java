package com.example.cinema_booking_backend.dto.ticket;

import lombok.Data;
import java.math.BigDecimal;
import java.util.UUID;

@Data
public class SeatWithStatusResponse {
    private UUID id;
    private String seatNumber;
    private String seatType;
    private Integer rowIndex;
    private Integer colIndex;
    private String colorCode;
    private BigDecimal price;
    private boolean isReserved;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getSeatNumber() { return seatNumber; }
    public void setSeatNumber(String seatNumber) { this.seatNumber = seatNumber; }

    public String getSeatType() { return seatType; }
    public void setSeatType(String seatType) { this.seatType = seatType; }

    public Integer getRowIndex() { return rowIndex; }
    public void setRowIndex(Integer rowIndex) { this.rowIndex = rowIndex; }

    public Integer getColIndex() { return colIndex; }
    public void setColIndex(Integer colIndex) { this.colIndex = colIndex; }

    public String getColorCode() { return colorCode; }
    public void setColorCode(String colorCode) { this.colorCode = colorCode; }

    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }

    public boolean isReserved() { return isReserved; }
    public void setReserved(boolean reserved) { isReserved = reserved; }
}


