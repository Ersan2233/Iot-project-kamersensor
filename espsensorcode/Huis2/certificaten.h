// Ingebouwde certificaten om https veilig te controleren (werkt met ESP32-core 3.x en 4.x).
#pragma once
#include <Arduino.h>
#include <NetworkClientSecure.h>

#if ESP_ARDUINO_VERSION_MAJOR < 4
extern const uint8_t certBundelStart[] asm("_binary_x509_crt_bundle_start");
extern const uint8_t certBundelEinde[] asm("_binary_x509_crt_bundle_end");
#endif

inline void gebruikCertificaten(NetworkClientSecure& c) {
#if ESP_ARDUINO_VERSION_MAJOR < 4
  c.setCACertBundle(certBundelStart, certBundelEinde - certBundelStart);
#else
  c.useBuiltinCACertBundle();
#endif
}
