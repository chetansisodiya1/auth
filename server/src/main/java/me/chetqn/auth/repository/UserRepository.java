package me.chetqn.auth.repository;

import java.util.Optional;

import jakarta.persistence.LockModeType;
import me.chetqn.auth.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface UserRepository extends JpaRepository<User, String> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> lockById(String id);

    boolean existsByIdAndSecurityVersionAndEnabledTrue(String id, long securityVersion);
}
