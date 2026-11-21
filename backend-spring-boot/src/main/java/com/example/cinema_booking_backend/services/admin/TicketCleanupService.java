package com.example.cinema_booking_backend.services.admin;

import com.example.cinema_booking_backend.enums.common.TicketStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
public class TicketCleanupService {

    @PersistenceContext
    private EntityManager entityManager;

    @Scheduled(fixedRate = 60000)
    @Transactional
    public void releaseExpiredTickets() {
        // Calculate the threshold time (current time minus 5 minutes)
        LocalDateTime expirationThreshold = LocalDateTime.now().minusMinutes(5);

        // Bulk update pending tickets that exceeded the 15-minute window to EXPIRED
        int updatedCount = entityManager.createQuery(
                        "UPDATE Ticket t SET t.status = :expiredStatus " +
                                "WHERE t.status = :pendingStatus AND t.createdAt < :expirationThreshold")
                .setParameter("expiredStatus", TicketStatus.EXPIRED)
                .setParameter("pendingStatus", TicketStatus.PENDING)
                .setParameter("expirationThreshold", expirationThreshold)
                .executeUpdate();

        if (updatedCount > 0) {
            System.out.println("[Scheduler] Successfully expired " + updatedCount + " unpaid pending tickets.");
        }
    }
}